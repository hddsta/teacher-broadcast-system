'use strict';
/**
 * 服务端 · 作用域过滤（Q2 / 权限收口）
 *
 * 原则：数据可见范围由服务端依据"鉴权层注入的 principal"决定，
 * 绝不信任客户端自称的角色/年级/班级参数。
 *   - admin        : 全校
 *   - grade_leader : 仅 managed_grade 指定年级
 *   - teacher      : 仅 classroom_ids 指定班级
 *
 * principal 必须由现有登录鉴权产生（见 PATCH-GUIDE），本模块只负责过滤。
 */

/** 计算该主体可见的班级集合；null 表示"不限（全校）" */
function visibleClassrooms(principal, allClassrooms, accessCfg) {
  principal = principal || {};
  allClassrooms = allClassrooms || [];
  accessCfg = accessCfg || {};
  const roles = accessCfg.roles || {};
  const role = principal.role;

  if (role === 'admin') return null; // 全校

  if (role === 'grade_leader') {
    const field = (roles.grade_leader && roles.grade_leader.from_field) || 'managed_grade';
    const grade = principal[field];
    if (!grade) return new Set(); // 年级未绑定 → 看不到任何数据（ fail-closed ）
    return new Set(allClassrooms.filter(c => c.grade === grade).map(c => c.id));
  }

  if (role === 'teacher') {
    const field = (roles.teacher && roles.teacher.from_field) || 'classroom_ids';
    const ids = principal[field];
    if (!Array.isArray(ids) || ids.length === 0) return new Set(); // 未绑定 → 空集
    return new Set(ids);
  }

  // 未知角色：fail-closed
  return new Set();
}

/** 按主体过滤任意带 classroom_id 的行 */
function filterRows(rows, principal, allClassrooms, accessCfg) {
  rows = rows || [];
  const visible = visibleClassrooms(principal, allClassrooms, accessCfg);
  if (visible === null) return rows.slice();          // 全校
  if (!visible || visible.size === 0) return [];      // 空集
  return rows.filter(r => visible.has(r.classroom_id));
}

/** 生成 REST 过滤下推参数（可选优化：让 handleRest 先按 id 过滤后再取） */
function scopeParams(principal, allClassrooms, accessCfg) {
  const visible = visibleClassrooms(principal, allClassrooms, accessCfg);
  if (visible === null) return null;
  return Array.from(visible || []);
}

/** 校验 principal 是否合法（防止伪造） */
function validatePrincipal(principal) {
  if (!principal || typeof principal !== 'object') return { ok: false, reason: 'missing_principal' };
  if (!principal.id) return { ok: false, reason: 'missing_id' };
  if (['admin', 'grade_leader', 'teacher'].indexOf(principal.role) === -1) return { ok: false, reason: 'bad_role' };
  if (!principal.school_id) return { ok: false, reason: 'missing_school' };
  return { ok: true };
}

module.exports = { visibleClassrooms, filterRows, scopeParams, validatePrincipal };
