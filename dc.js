/* Minimal runtime for .dc.html templates: renders <x-dc> markup with React. */
(function () {
  var h = React.createElement;
  var VOID = { br: 1, input: 1, img: 1, meta: 1, link: 1, hr: 1, col: 1, source: 1, wbr: 1 };
  var TABLEISH = { table: 1, thead: 1, tbody: 1, tfoot: 1, tr: 1, select: 1, colgroup: 1, ul: 1, ol: 1 };
  var RENAME = { 'class': 'className', 'for': 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength', colspan: 'colSpan', rowspan: 'rowSpan', inputmode: 'inputMode', autocomplete: 'autoComplete', autofocus: 'autoFocus', spellcheck: 'spellCheck', crossorigin: 'crossOrigin' };
  var BOOL = { disabled: 1, checked: 1, selected: 1, readOnly: 1, hidden: 1, required: 1, multiple: 1, autoFocus: 1 };
  var dec = document.createElement('textarea');
  function decode(s) { if (s.indexOf('&') < 0) return s; dec.innerHTML = s; return dec.value; }

  function parse(src) {
    var root = { tag: '#root', attrs: [], kids: [] }, stack = [root], i = 0, n = src.length;
    var attrRe = /([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    while (i < n) {
      var lt = src.indexOf('<', i);
      if (lt < 0) lt = n;
      if (lt > i) stack[stack.length - 1].kids.push({ text: decode(src.slice(i, lt)) });
      if (lt >= n) break;
      if (src.startsWith('<!--', lt)) { var e = src.indexOf('-->', lt); i = e < 0 ? n : e + 3; continue; }
      if (src[lt + 1] === '/') {
        var gt = src.indexOf('>', lt), name = src.slice(lt + 2, gt).trim().toLowerCase();
        for (var k = stack.length - 1; k > 0; k--) if (stack[k].tag === name) { stack.length = k; break; }
        i = gt + 1; continue;
      }
      // find end of tag, respecting quotes
      var j = lt + 1, q = null;
      while (j < n) { var c = src[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j++; }
      var body = src.slice(lt + 1, j), self = /\/\s*$/.test(body);
      if (self) body = body.replace(/\/\s*$/, '');
      var m = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(body);
      if (!m) { stack[stack.length - 1].kids.push({ text: '<' }); i = lt + 1; continue; }
      var node = { tag: m[1], attrs: [], kids: [] }, rest = body.slice(m[1].length), a;
      attrRe.lastIndex = 0;
      while ((a = attrRe.exec(rest))) node.attrs.push([a[1], a[2] != null ? decode(a[2]) : a[3] != null ? decode(a[3]) : a[4] != null ? decode(a[4]) : null]);
      stack[stack.length - 1].kids.push(node);
      var low = node.tag.toLowerCase();
      if (!self && !VOID[low]) stack.push(node);
      i = j + 1;
    }
    return root;
  }

  function lookup(expr, scope) {
    expr = expr.trim();
    if (expr === 'true') return true; if (expr === 'false') return false;
    if (expr === 'null') return null; if (expr === 'undefined') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(expr)) return Number(expr);
    if (/^(['"]).*\1$/.test(expr)) return expr.slice(1, -1);
    var parts = expr.split('.'), v = scope;
    for (var p = 0; p < parts.length; p++) { if (v == null) return undefined; v = v[parts[p]]; }
    return v;
  }
  var ONE = /^\s*\{\{([^}]*)\}\}\s*$/, ANY = /\{\{([^}]*)\}\}/g;
  function val(raw, scope) {
    if (raw == null) return raw;
    var m = ONE.exec(raw);
    if (m) return lookup(m[1], scope);
    if (raw.indexOf('{{') < 0) return raw;
    return raw.replace(ANY, function (_, e) { var v = lookup(e, scope); return v == null ? '' : String(v); });
  }
  function camel(s) { return s.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); }); }
  function styleObj(s) {
    var o = {};
    if (!s) return o;
    if (typeof s === 'object') return s;
    var depth = 0, cur = '', parts = [];
    for (var i = 0; i < s.length; i++) { var c = s[i]; if (c === '(') depth++; if (c === ')') depth--; if (c === ';' && !depth) { parts.push(cur); cur = ''; } else cur += c; }
    parts.push(cur);
    parts.forEach(function (d) {
      var k = d.indexOf(':'); if (k < 0) return;
      var prop = d.slice(0, k).trim(), v = d.slice(k + 1).trim(); if (!prop) return;
      var imp = /!important$/.test(v); if (imp) v = v.replace(/\s*!important$/, '');
      o[prop.startsWith('--') ? prop : camel(prop)] = v;
    });
    return o;
  }

  function render(node, scope, key) {
    if (node.text != null) {
      var t = node.text;
      if (/^\s*$/.test(t)) return null;
      return t.indexOf('{{') < 0 ? t : t.replace(ANY, function (_, e) { var v = lookup(e, scope); return v == null ? '' : String(v); });
    }
    var tag = node.tag, low = tag.toLowerCase(), A = {};
    node.attrs.forEach(function (p) { A[p[0]] = p[1]; });
    if (low === 'sc-if') return lookup((A.value || '').replace(/[{}]/g, ''), scope) ? h(React.Fragment, { key: key }, kids(node, scope)) : null;
    if (low === 'sc-for') {
      var list = val(A.list, scope) || [], as = A.as || 'item';
      return h(React.Fragment, { key: key }, list.map(function (it, idx) {
        var s = Object.create(scope); s[as] = it; s.$index = idx;
        return h(React.Fragment, { key: idx }, kids(node, s));
      }));
    }
    var props = { key: key }, hasHandler = false;
    node.attrs.forEach(function (p) { if (/^on[A-Z]/.test(p[0]) && /^(onChange|onInput)$/.test(p[0])) hasHandler = true; });
    node.attrs.forEach(function (p) {
      var name = p[0], raw = p[1];
      if (/^hint-/.test(name)) return;
      var v = raw == null ? true : val(raw, scope);
      if (RENAME[name]) name = RENAME[name];
      else if (name.indexOf('-') > 0 && !/^(aria|data)-/.test(name)) name = camel(name);
      if (name === 'style') { props.style = styleObj(v); return; }
      if (BOOL[name]) { v = v === true || v === '' || (v && v !== 'false'); }
      if (name === 'value' && (low === 'input' || low === 'textarea' || low === 'select')) {
        if (!hasHandler) { props.defaultValue = v == null ? '' : v; return; }
        if (v == null) v = '';
      }
      if (name === 'checked' && !hasHandler) { props.defaultChecked = v; return; }
      if (name === 'selected' && low === 'option') return;
      props[name] = v;
    });
    if (low === 'select' && props.value === undefined && props.defaultValue === undefined) {
      var pick;
      node.kids.forEach(function (o) {
        if (!o.tag || o.tag.toLowerCase() !== 'option') return;
        var sel = null, ov = null;
        o.attrs.forEach(function (p) { if (p[0] === 'selected') sel = p[1] == null ? true : val(p[1], scope); if (p[0] === 'value') ov = val(p[1], scope); });
        if (pick === undefined && sel && sel !== 'false') pick = ov != null ? ov : textOf(o);
      });
      if (pick !== undefined) { if (hasHandler) props.value = pick; else props.defaultValue = pick; }
    }
    if (low === 'textarea') { if (props.value === undefined && props.defaultValue === undefined) props.defaultValue = textOf(node); return h('textarea', props); }
    if (VOID[low]) return h(tag, props);
    var c = kids(node, scope);
    return c.length ? h.apply(null, [tag, props].concat(c)) : h(tag, props);
  }
  function textOf(n) { return n.kids.map(function (k) { return k.text != null ? k.text : textOf(k); }).join(''); }
  function kids(node, scope) {
    var out = [], low = (node.tag || '').toLowerCase();
    node.kids.forEach(function (k, idx) {
      if (k.text != null && /^\s*$/.test(k.text)) { if (!TABLEISH[low] && k.text.indexOf('\n') < 0 && k.text.length) out.push(' '); return; }
      var r = render(k, scope, idx);
      if (r != null) out.push(r);
    });
    return out;
  }

  window.DCLogic = class extends React.Component {
    render() {
      var vals = this.renderVals ? this.renderVals() : {};
      var c = kids(this.constructor.__tree, vals);
      return h(React.Fragment, null, c);
    }
  };

  window.mountDC = function (templateId, logicId, el) {
    var tpl = document.getElementById(templateId).textContent;
    var ls = document.getElementById(logicId);
    var Comp = new Function('React', 'DCLogic', ls.textContent + '\n;return Component;')(React, window.DCLogic);
    Comp.__tree = parse(tpl);
    var props = {};
    try { var dp = JSON.parse(ls.getAttribute('data-props') || '{}'); Object.keys(dp).forEach(function (k) { if (k[0] !== '$' && dp[k] && 'default' in dp[k]) props[k] = dp[k]['default']; }); } catch (e) {}
    ReactDOM.createRoot(el).render(h(Comp, props));
  };
})();
