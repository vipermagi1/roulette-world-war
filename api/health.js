/*
 * api/health.js — 배포 상태 점검
 * GET /api/health → { ok, supabaseConfigured, tablesReady, roomsTable, detail, time }
 */
'use strict';

var sb = require('./_supabase.js');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sb.sendJson(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  }
  var configured = sb.isConfigured();
  var roomsTable = null;
  var tablesReady = false;
  var detail = null;

  if (configured) {
    // 컬럼까지 확인해서 스키마가 어긋난 경우도 잡아냅니다.
    var out = await sb.rest('rww_rooms?select=code,map_key,phase,version,state,p1_token,p2_token&limit=1');
    roomsTable = out.ok;
    tablesReady = !!out.ok;
    if (!tablesReady) {
      var errLike = { status: out.status, message: out.error, code: out.code };
      detail = sb.missingTableError(errLike) ? 'TABLES_NOT_READY_RUN_SQL_SCHEMA' : ('DB_ERROR: ' + (out.error || 'unknown'));
    }
  } else {
    detail = 'SUPABASE_ENV_NOT_SET';
  }

  sb.sendJson(res, 200, {
    ok: true,
    supabaseConfigured: configured,
    tablesReady: tablesReady,
    roomsTable: roomsTable,
    detail: detail,
    time: new Date().toISOString()
  });
};
