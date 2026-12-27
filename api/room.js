/*
 * api/room.js — 온라인 방 코드 실시간 대전 (Supabase public.rww_rooms)
 *
 * GET  /api/room?code=0123&since=3&token=...  → 방 상태 + since 이후의 마지막 스핀 이벤트 조회
 * POST /api/room  { action: 'create'|'join'|'updateLobby'|'start'|'spin'|'rematch', code?, token?, ... }
 *
 * 방 코드는 '0'~'9' 숫자 4자리 문자열('0000'~'9999', 앞자리 0 보존).
 *
 * 핵심:
 *  · 방 상태 전체는 rww_rooms.state(jsonb), 낙관적 동시성(version)으로 중복 스핀/덮어쓰기 방지
 *  · 비밀 토큰(p1_token / p2_token)은 서버에서만 생성·보관하고 GET·브로드캐스트 응답에는 절대 포함하지 않음
 *    → 남의 차례를 대신 돌리거나 상대방 행세를 할 수 없음
 *  · 스핀 결과(wheel1·wheel2·angle1·angle2·winnerId·loserId·transferred…)는 서버가 "한 번" 계산해
 *    lastEvent 로 저장 → 양쪽 브라우저가 같은 각도·같은 승자를 똑같이 재생
 *  · 로컬 2인 대전과 같은 rww-core.js 순수 함수를 사용
 */
'use strict';

var crypto = require('crypto');
var sb = require('./_supabase.js');
var Core = require('../rww-core.js');

var TABLE = 'rww_rooms';
var ROOM_TTL_MS = 7 * 24 * 3600 * 1000;
var MAX_CODE_ATTEMPTS = 20;
var DEFAULT_SEAT1 = '플레이어 1';
var DEFAULT_SEAT2 = '플레이어 2';

/* ------------------------------------------------------------ helpers */
function nowIso() { return new Date().toISOString(); }

function newToken() { return crypto.randomBytes(18).toString('base64url'); }

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch (e) { return false; }
}

/** 숫자 4자리 방 코드 ('0000'~'9999', 앞자리 0 보존) */
function makeCode() {
  return String(crypto.randomInt(0, 10000)).padStart(4, '0');
}

/** crypto 기반 0..1 난수 (Math.random 보다 예측 어려움) */
function cryptoRng() {
  return crypto.randomInt(0, 1000000) / 1000000;
}

function newEventId(seq) {
  return 'ev-' + seq + '-' + crypto.randomBytes(4).toString('hex');
}

function slotOfRole(role) { return role === 'p2' ? 2 : 1; }

function roleOf(room, token) {
  if (typeof token !== 'string' || !token) return null;
  if (safeEqual(room.p1Token, token)) return 'p1';
  if (safeEqual(room.p2Token, token)) return 'p2';
  return null;
}

function rowToRoom(row) {
  var st = row.state && typeof row.state === 'object' ? row.state : {};
  return {
    code: row.code,
    mapKey: row.map_key || st.mapKey || 'world',
    phase: row.phase || st.phase || 'lobby',
    version: row.version,
    p1Token: row.p1_token || '',
    p2Token: row.p2_token || '',
    state: st
  };
}

/** 로비 상태(아직 대전 전) 생성 */
function createLobbyState(mapKey, p1) {
  return {
    mapKey: mapKey,
    players: {
      p1: { name: p1.name, countryId: p1.countryId || null },
      p2: null
    },
    ownerByCountry: null,
    ownerMeta: null,
    retriesLeft: Core.createRetries(),
    turn: null,
    currentOwnerId: null,
    turnCount: 0,
    phase: 'lobby',
    winnerId: null,
    winnerSlot: null,
    eliminated: [],
    eventSeq: 0,
    lastEvent: null,
    updatedAt: null
  };
}

/** 응답용 공개 방 정보 — 토큰(p1_token/p2_token)은 절대 포함하지 않음 */
function publicRoom(room) {
  var st = room.state || {};
  var players = { p1: null, p2: null };
  if (st.players && st.players.p1) players.p1 = { name: st.players.p1.name || '', countryId: st.players.p1.countryId || null };
  if (st.players && st.players.p2) players.p2 = { name: st.players.p2.name || '', countryId: st.players.p2.countryId || null };
  return {
    code: room.code,
    mapKey: room.mapKey,
    phase: room.phase,
    version: room.version,
    players: players,
    ownerByCountry: st.ownerByCountry || null,
    ownerMeta: st.ownerMeta || null,
    retriesLeft: Core.normalizeRetries(st.retriesLeft),
    turn: (st.turn === 1 || st.turn === 2) ? st.turn : null,
    currentOwnerId: st.currentOwnerId || null,
    turnCount: st.turnCount || 0,
    eventSeq: st.eventSeq || 0,
    winnerId: st.winnerId || null,
    winnerSlot: (st.winnerSlot === 1 || st.winnerSlot === 2) ? st.winnerSlot : null,
    eliminated: Array.isArray(st.eliminated) ? st.eliminated.slice() : [],
    lastEvent: st.lastEvent || null,
    updatedAt: st.updatedAt || null
  };
}

/* ------------------------------------------------------------ DB */
async function loadRoom(code) {
  var r = await sb.rest(TABLE + '?code=eq.' + encodeURIComponent(code) +
    '&select=code,map_key,phase,version,state,p1_token,p2_token&limit=1');
  if (!r.ok) return { ok: false, status: r.status, error: r.error, code: r.code };
  var rows = Array.isArray(r.data) ? r.data : [];
  if (!rows.length) return { ok: true, room: null };
  return { ok: true, room: rowToRoom(rows[0]) };
}

/**
 * 낙관적 동시성 저장: version 이 그대로일 때만 version+1 로 저장.
 * patch: { mapKey?, p2Token? }
 */
async function saveRoom(room, nextState, patch) {
  patch = patch || {};
  var iso = nowIso();
  nextState.updatedAt = iso;
  var nextVersion = room.version + 1;
  var body = {
    state: nextState,
    version: nextVersion,
    phase: nextState.phase || room.phase,
    updated_at: iso
  };
  if (patch.mapKey) body.map_key = patch.mapKey;
  if (Object.prototype.hasOwnProperty.call(patch, 'p2Token')) body.p2_token = patch.p2Token;
  var r = await sb.rest(TABLE + '?code=eq.' + encodeURIComponent(room.code) + '&version=eq.' + room.version, {
    method: 'PATCH',
    body: body,
    prefer: 'return=representation'
  });
  if (!r.ok) return { ok: false, status: r.status, error: r.error, code: r.code };
  var rows = Array.isArray(r.data) ? r.data : [];
  if (!rows.length) return { ok: false, conflict: true };
  return { ok: true, version: nextVersion };
}

/** DB 오류를 사용자 친화적 응답으로 */
function failFromDb(res, out) {
  if (out && sb.missingTableError({ status: out.status, message: out.error, code: out.code })) {
    return sb.sendJson(res, 503, { ok: false, error: 'ONLINE_NOT_READY', detail: 'TABLES_NOT_READY' });
  }
  if (out && (out.code === 'SUPABASE_NOT_CONFIGURED' || out.status === 503)) {
    return sb.sendJson(res, 503, { ok: false, error: 'ONLINE_NOT_READY', detail: 'SUPABASE_ENV_NOT_SET' });
  }
  return sb.sendJson(res, 502, { ok: false, error: 'DB_ERROR' });
}

async function respondConflict(res, code, reason) {
  var out = await loadRoom(code);
  var payload = { ok: false, error: 'VERSION_CONFLICT', reason: reason || 'STALE_VERSION' };
  if (out.ok && out.room) {
    payload.version = out.room.version;
    payload.room = publicRoom(out.room);
  }
  return sb.sendJson(res, 409, payload);
}

/* ------------------------------------------------------------ actions */

async function actionCreate(res, body) {
  var mapKey = body.mapKey === undefined || body.mapKey === null || body.mapKey === '' ? 'world' : String(body.mapKey);
  if (!Core.isValidMapKey(mapKey)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_MAP' });
  var defs = Core.defaultStarts(mapKey);
  var cVal = body.countryId !== undefined ? body.countryId : (body.p1Country !== undefined ? body.p1Country : body.country);
  var rawCountry = cVal !== undefined && cVal !== null && cVal !== '' ? String(cVal) : defs[0];
  if (!rawCountry || !Core.countryInMap(mapKey, rawCountry)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_COUNTRY' });
  var nameVal = body.playerName !== undefined ? body.playerName : (body.p1Name !== undefined ? body.p1Name : body.name);
  var name = Core.normName(nameVal, DEFAULT_SEAT1);
  var token = newToken();
  var iso = nowIso();

  for (var attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    var code = makeCode();
    var state = createLobbyState(mapKey, { name: name, countryId: rawCountry });
    state.updatedAt = iso;
    var ins = await sb.rest(TABLE, {
      method: 'POST',
      body: {
        code: code,
        map_key: mapKey,
        phase: 'lobby',
        version: 1,
        state: state,
        p1_token: token,
        p2_token: null,
        created_at: iso,
        updated_at: iso
      },
      prefer: 'return=minimal'
    });
    if (ins.ok) {
      // 오래된 방 정리(가끔, 실패해도 무시)
      try {
        var cutoff = new Date(Date.now() - ROOM_TTL_MS).toISOString();
        await sb.rest(TABLE + '?updated_at=lt.' + encodeURIComponent(cutoff), { method: 'DELETE', prefer: 'return=minimal' });
      } catch (e) { /* noop */ }
      var room = { code: code, mapKey: mapKey, phase: 'lobby', version: 1, p1Token: token, p2Token: '', state: state };
      return sb.sendJson(res, 200, {
        ok: true,
        code: code,
        seat: 1,
        token: token,
        version: 1,
        room: publicRoom(room)
      });
    }
    if (ins.status !== 409) return failFromDb(res, ins);
    // 409: 방 코드 충돌 → 다른 코드로 다시 시도
  }
  return sb.sendJson(res, 500, { ok: false, error: 'CODE_GENERATION_FAILED' });
}

async function actionJoin(res, room, body) {
  var st = room.state;
  var token = typeof body.token === 'string' ? body.token : '';
  if (token) {
    var existingRole = roleOf(room, token);
    if (existingRole) {
      // 이미 이 방에 들어와 있는 토큰 → 같은 좌석으로 재접속
      return sb.sendJson(res, 200, {
        ok: true,
        code: room.code,
        seat: slotOfRole(existingRole),
        token: token,
        version: room.version,
        room: publicRoom(room)
      });
    }
  }
  if (room.phase !== 'lobby') return sb.sendJson(res, 409, { ok: false, error: 'GAME_ALREADY_STARTED' });
  if (st.players.p2) return sb.sendJson(res, 409, { ok: false, error: 'ROOM_FULL' });

  var joinCountry = body.countryId !== undefined ? body.countryId : (body.p2Country !== undefined ? body.p2Country : body.country);
  var countryId = null;
  if (joinCountry) {
    countryId = String(joinCountry);
    if (!Core.countryInMap(room.mapKey, countryId)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_COUNTRY' });
    if (countryId === st.players.p1.countryId) return sb.sendJson(res, 409, { ok: false, error: 'COUNTRY_TAKEN' });
  }
  var p2token = newToken();
  st.players.p2 = {
    name: Core.normName(body.playerName !== undefined ? body.playerName : (body.p2Name !== undefined ? body.p2Name : body.name), DEFAULT_SEAT2),
    countryId: countryId
  };
  var saved = await saveRoom(room, st, { p2Token: p2token });
  if (!saved.ok) {
    if (saved.conflict) return respondConflict(res, room.code);
    return failFromDb(res, saved);
  }
  room.version = saved.version;
  room.p2Token = p2token;
  room.phase = st.phase;
  return sb.sendJson(res, 200, {
    ok: true,
    code: room.code,
    seat: 2,
    token: p2token,
    version: room.version,
    room: publicRoom(room)
  });
}

async function actionUpdateLobby(res, room, role, body) {
  if (room.phase !== 'lobby') return sb.sendJson(res, 409, { ok: false, error: 'NOT_IN_LOBBY' });
  var st = room.state;
  var slot = slotOfRole(role);
  var me = st.players['p' + slot];
  if (!me) return sb.sendJson(res, 409, { ok: false, error: 'PLAYER_NOT_FOUND' });
  var otherKey = slot === 1 ? 'p2' : 'p1';
  var changedMap = false;

  if (body.mapKey !== undefined && body.mapKey !== null && body.mapKey !== '') {
    if (role !== 'p1') return sb.sendJson(res, 403, { ok: false, error: 'HOST_ONLY' });
    var mk = String(body.mapKey);
    if (!Core.isValidMapKey(mk)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_MAP' });
    if (mk !== room.mapKey) {
      room.mapKey = mk;
      st.mapKey = mk;
      changedMap = true;
      // 새 지도에 없는 시작 나라는 비우고, 지도 기본값으로 보정 (두 사람이 겹치지 않게)
      var defs = Core.defaultStarts(mk);
      ['p1', 'p2'].forEach(function (k) {
        if (st.players[k] && st.players[k].countryId && !Core.countryInMap(mk, st.players[k].countryId)) {
          st.players[k].countryId = null;
        }
      });
      if (st.players.p1 && !st.players.p1.countryId) st.players.p1.countryId = defs[0];
      if (st.players.p2 && !st.players.p2.countryId) {
        st.players.p2.countryId = (defs[1] && defs[1] !== st.players.p1.countryId) ? defs[1] : null;
      }
    }
  }

  var nameVal = body.playerName !== undefined ? body.playerName : (slot === 1 ? body.p1Name : body.p2Name);
  if (nameVal !== undefined && nameVal !== null) {
    me.name = Core.normName(nameVal, me.name || (slot === 1 ? DEFAULT_SEAT1 : DEFAULT_SEAT2));
  }

  var otherCountry = st.players[otherKey] ? st.players[otherKey].countryId : null;
  var cIn = body.countryId !== undefined ? body.countryId
    : (slot === 1 ? (body.p1Country !== undefined ? body.p1Country : body.p1CountryId) : (body.p2Country !== undefined ? body.p2Country : body.p2CountryId));
  if (cIn !== undefined && cIn !== null && cIn !== '') {
    var cid = String(cIn);
    if (!Core.countryInMap(room.mapKey, cid)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_COUNTRY' });
    if (otherCountry && cid === otherCountry) return sb.sendJson(res, 409, { ok: false, error: 'COUNTRY_TAKEN' });
    me.countryId = cid;
  }

  var saved = await saveRoom(room, st, changedMap ? { mapKey: room.mapKey } : {});
  if (!saved.ok) {
    if (saved.conflict) return respondConflict(res, room.code);
    return failFromDb(res, saved);
  }
  room.version = saved.version;
  room.phase = st.phase;
  return sb.sendJson(res, 200, { ok: true, version: room.version, room: publicRoom(room) });
}

async function actionStart(res, room, role) {
  if (role !== 'p1') return sb.sendJson(res, 403, { ok: false, error: 'HOST_ONLY' });
  if (room.phase !== 'lobby') return sb.sendJson(res, 409, { ok: false, error: 'NOT_IN_LOBBY' });
  var st = room.state;
  if (!st.players || !st.players.p1) return sb.sendJson(res, 409, { ok: false, error: 'PLAYER_NOT_FOUND' });
  if (!st.players.p2) return sb.sendJson(res, 409, { ok: false, error: 'WAITING_FOR_PLAYER' });

  var defs = Core.defaultStarts(room.mapKey);
  if (!st.players.p1.countryId || !Core.countryInMap(room.mapKey, st.players.p1.countryId)) {
    st.players.p1.countryId = defs[0];
  }
  if (!st.players.p2.countryId || !Core.countryInMap(room.mapKey, st.players.p2.countryId)) {
    var alt = [defs[1], defs[0]].filter(function (c) { return c && c !== st.players.p1.countryId; })[0];
    st.players.p2.countryId = alt || null;
  }
  if (!st.players.p2.countryId) return sb.sendJson(res, 409, { ok: false, error: 'COUNTRY_NOT_SELECTED' });
  if (st.players.p1.countryId === st.players.p2.countryId) return sb.sendJson(res, 409, { ok: false, error: 'COUNTRY_TAKEN' });

  var game = Core.createState(room.mapKey,
    { name: st.players.p1.name, countryId: st.players.p1.countryId },
    { name: st.players.p2.name, countryId: st.players.p2.countryId });
  room.state = game;
  room.phase = 'playing';
  var saved = await saveRoom(room, game, {});
  if (!saved.ok) {
    if (saved.conflict) return respondConflict(res, room.code);
    return failFromDb(res, saved);
  }
  room.version = saved.version;
  return sb.sendJson(res, 200, { ok: true, version: room.version, room: publicRoom(room), event: null });
}

async function actionSpin(res, room, role, body) {
  var st = room.state;
  if (room.phase !== 'playing' || st.phase !== 'playing') return sb.sendJson(res, 409, { ok: false, error: 'NOT_PLAYING' });
  if (body.expectedVersion !== undefined && body.expectedVersion !== null && Number(body.expectedVersion) !== room.version) {
    return respondConflict(res, room.code, 'STALE_VERSION');
  }
  var slot = slotOfRole(role);
  if (st.turn !== slot) {
    return sb.sendJson(res, 403, { ok: false, error: 'NOT_YOUR_TURN', turnSlot: st.turn });
  }
  var out = null;
  try {
    out = Core.spin(st, cryptoRng, Date.now(), 'online', newEventId((st.eventSeq || 0) + 1));
  } catch (e) {
    out = null;
  }
  if (!out) return sb.sendJson(res, 409, { ok: false, error: 'SPIN_FAILED' });

  var nextState = out.state;
  room.state = nextState;
  room.phase = nextState.phase;
  var saved = await saveRoom(room, nextState, {});
  if (!saved.ok) {
    if (saved.conflict) return respondConflict(res, room.code);
    return failFromDb(res, saved);
  }
  room.version = saved.version;
  return sb.sendJson(res, 200, { ok: true, version: room.version, event: out.event, room: publicRoom(room) });
}

async function actionRematch(res, room, role) {
  if (room.phase === 'playing') return sb.sendJson(res, 409, { ok: false, error: 'GAME_STILL_RUNNING' });
  if (room.phase !== 'finished') return sb.sendJson(res, 409, { ok: false, error: 'NOT_FINISHED' });
  var st = room.state;
  if (!st.players || !st.players.p1 || !st.players.p2) return sb.sendJson(res, 409, { ok: false, error: 'WAITING_FOR_PLAYER' });

  var lobby = createLobbyState(room.mapKey, { name: st.players.p1.name, countryId: st.players.p1.countryId });
  lobby.players.p2 = { name: st.players.p2.name, countryId: st.players.p2.countryId };
  var defs = Core.defaultStarts(room.mapKey);
  if (!lobby.players.p1.countryId || !Core.countryInMap(room.mapKey, lobby.players.p1.countryId)) {
    lobby.players.p1.countryId = defs[0];
  }
  if (!lobby.players.p2.countryId || !Core.countryInMap(room.mapKey, lobby.players.p2.countryId) ||
      lobby.players.p2.countryId === lobby.players.p1.countryId) {
    lobby.players.p2.countryId = (defs[1] && defs[1] !== lobby.players.p1.countryId) ? defs[1] : null;
  }
  room.state = lobby;
  room.phase = 'lobby';
  var saved = await saveRoom(room, lobby, {});
  if (!saved.ok) {
    if (saved.conflict) return respondConflict(res, room.code);
    return failFromDb(res, saved);
  }
  room.version = saved.version;
  return sb.sendJson(res, 200, { ok: true, version: room.version, room: publicRoom(room) });
}

/* ------------------------------------------------------------ handler */
module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      var url = new URL(req.url || '/api/room', 'http://localhost');
      var qCode = Core.normRoomCode(url.searchParams.get('code') || '');
      if (!Core.isValidRoomCode(qCode)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_CODE' });
      if (!sb.isConfigured()) return sb.sendJson(res, 503, { ok: false, error: 'ONLINE_NOT_READY', detail: 'SUPABASE_ENV_NOT_SET' });
      var since = parseInt(url.searchParams.get('since') || '0', 10);
      if (!isFinite(since) || since < 0) since = 0;
      var out = await loadRoom(qCode);
      if (!out.ok) return failFromDb(res, out);
      if (!out.room) return sb.sendJson(res, 404, { ok: false, error: 'ROOM_NOT_FOUND' });
      var st = out.room.state || {};
      var token = url.searchParams.get('token') || '';
      var role = roleOf(out.room, token);
      var evSeq = st.eventSeq || 0;
      var events = [];
      if (st.lastEvent && evSeq > since) events.push(st.lastEvent);
      return sb.sendJson(res, 200, {
        ok: true,
        code: qCode,
        role: role,
        version: out.room.version,
        eventSeq: evSeq,
        room: publicRoom(out.room),
        events: events,
        serverTime: Date.now()
      });
    }

    if (req.method === 'POST') {
      var body = await sb.parseBody(req);
      if (!body || typeof body !== 'object') return sb.sendJson(res, 400, { ok: false, error: 'BAD_JSON' });
      var action = String(body.action || '');
      if (!sb.isConfigured()) return sb.sendJson(res, 503, { ok: false, error: 'ONLINE_NOT_READY', detail: 'SUPABASE_ENV_NOT_SET' });
      if (action === 'create') return await actionCreate(res, body);

      var code = Core.normRoomCode(body.code || '');
      if (!Core.isValidRoomCode(code)) return sb.sendJson(res, 400, { ok: false, error: 'BAD_CODE' });
      var loaded = await loadRoom(code);
      if (!loaded.ok) return failFromDb(res, loaded);
      if (!loaded.room) return sb.sendJson(res, 404, { ok: false, error: 'ROOM_NOT_FOUND' });
      var room = loaded.room;

      if (action === 'join') return await actionJoin(res, room, body);

      // ↓ 여기부터는 토큰 인증이 필요합니다.
      var role2 = roleOf(room, typeof body.token === 'string' ? body.token : '');
      if (!role2) return sb.sendJson(res, 403, { ok: false, error: 'BAD_TOKEN' });

      if (action === 'updateLobby') return await actionUpdateLobby(res, room, role2, body);
      if (action === 'start') return await actionStart(res, room, role2);
      if (action === 'spin') return await actionSpin(res, room, role2, body);
      if (action === 'rematch') return await actionRematch(res, room, role2);
      return sb.sendJson(res, 400, { ok: false, error: 'UNKNOWN_ACTION' });
    }

    res.setHeader('Allow', 'GET, POST');
    return sb.sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  } catch (e) {
    return sb.sendJson(res, 500, { ok: false, error: 'SERVER_ERROR' });
  }
};

module.exports._internals = {
  publicRoom: publicRoom,
  roleOf: roleOf,
  makeCode: makeCode,
  rowToRoom: rowToRoom,
  createLobbyState: createLobbyState
};
