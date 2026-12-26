/*
 * api/_supabase.js — 서버리스 함수 전용 Supabase REST 도우미
 *
 * · SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 는 "서버 환경변수(process.env)"에서만 읽습니다.
 *   브라우저로 절대 내려보내지 않으며, 이 파일은 밑줄(_)로 시작해 API 엔드포인트로 노출되지 않습니다.
 * · 외부 npm 패키지 0개: Node 내장 fetch 만 사용합니다.
 * · 이 프로젝트가 쓰는 테이블은 public.rww_rooms 하나뿐입니다 (다른 프로젝트 테이블과 완전히 분리).
 * · 저장소(공개 GitHub)에 키를 하드코딩하지 마세요 — 오직 환경변수만 사용합니다.
 */
'use strict';

var SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
var SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '');
var MAX_BODY_BYTES = 64 * 1024;

function isConfigured() {
  return !!(SUPABASE_URL && SERVICE_KEY);
}

function missingTableError(err) {
  if (!err) return false;
  var st = err.status;
  var msg = String(err.message || err.error || '');
  return st === 404 || st === 406 ||
    /PGRST205|42P01|does not exist|schema cache|Could not find the table/i.test(msg);
}

/**
 * Supabase REST(/rest/v1) 호출
 * @returns {Promise<{ok:boolean,status:number,data:any,error:string|null,code:string|null}>}
 */
async function rest(path, opts) {
  opts = opts || {};
  if (!isConfigured()) {
    return { ok: false, status: 503, data: null, error: 'SUPABASE_NOT_CONFIGURED', code: 'SUPABASE_NOT_CONFIGURED' };
  }
  var headers = {
    apikey: SERVICE_KEY,
    Authorization: 'Bearer ' + SERVICE_KEY,
    Accept: 'application/json'
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.prefer) headers.Prefer = opts.prefer;
  var init = { method: opts.method || 'GET', headers: headers };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  try {
    var res = await fetch(SUPABASE_URL + '/rest/v1/' + path, init);
    var text = await res.text();
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = text; }
    }
    var errMsg = null, code = null;
    if (!res.ok) {
      errMsg = (data && (data.message || data.hint || data.error_description || data.error)) || text || ('HTTP ' + res.status);
      code = (data && data.code) || null;
    }
    return { ok: res.ok, status: res.status, data: data, error: errMsg, code: code };
  } catch (e) {
    return { ok: false, status: 502, data: null, error: 'UPSTREAM_FETCH_FAILED', code: 'FETCH_FAILED' };
  }
}

function sendJson(res, status, obj) {
  var body = JSON.stringify(obj);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

function parseBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    if (typeof req.body === 'string') {
      if (req.body.length > MAX_BODY_BYTES) return null;
      try { return JSON.parse(req.body); } catch (e) { return null; }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_BODY_BYTES) return null;
      try { return JSON.parse(req.body.toString('utf8')); } catch (e) { return null; }
    }
  }
  return new Promise(function (resolve) {
    var chunks = []; var size = 0; var done = false;
    req.on('data', function (c) {
      size += c.length;
      if (size > MAX_BODY_BYTES) { done = true; try { req.destroy(); } catch (e) { /* noop */ } resolve(null); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (done) return;
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch (e) { resolve(null); }
    });
    req.on('error', function () { resolve(null); });
    setTimeout(function () { if (!done) { done = true; resolve(null); } }, 8000);
  });
}

module.exports = {
  isConfigured: isConfigured,
  rest: rest,
  sendJson: sendJson,
  parseBody: parseBody,
  missingTableError: missingTableError,
  MAX_BODY_BYTES: MAX_BODY_BYTES
};
