/* Loads the compiled design-system bundle when present; otherwise compiles the component sources in the browser (preview only). Requires React, ReactDOM and Babel standalone loaded first. */
(function () {
  var root = (document.currentScript && document.currentScript.src || '').replace(/components\/ds-loader\.js.*$/, '');
  function get(u) { try { var x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); return x.status >= 200 && x.status < 300 ? x.responseText : null; } catch (e) { return null; } }
  function find() { var ks = Object.keys(window); for (var i = 0; i < ks.length; i++) { try { var v = window[ks[i]]; if (v && v !== window && typeof v === 'object' && v.Button && v.StatusPill) return v; } catch (e) {} } return null; }
  var bundle = get(root + '_ds_bundle.js');
  if (bundle) { try { (0, eval)(bundle); } catch (e) { console.warn('ds bundle failed', e); } }
  var ns = null;
  try { ns = window.PraxisDesignSystem || find(); } catch (e) {}
  if (!ns) { try {
    var FILES = ["brand/Icon","brand/Logo","brand/DotTitle","actions/Button","actions/IconButton","forms/TextField","forms/Select","forms/SearchField","forms/Checkbox","forms/Switch","feedback/StatusPill","feedback/Tag","feedback/Notice","feedback/Toast","feedback/Skeleton","feedback/EmptyState","navigation/NavPill","navigation/TopBar","navigation/FilterTabs","navigation/BottomTabs","layout/Hero","layout/StatRow","layout/EditorialSection","layout/Card","overlays/Dialog","overlays/Menu","data/Avatar","data/ExpandableRow","data/DetailGrid","data/BarRow"];
    var src = FILES.map(function (f) { return (get(root + 'components/' + f + '.jsx') || '').replace(/^import .*$/gm, '').replace(/^export (function|const) /gm, '$1 '); }).join('\n');
    var names = []; src.replace(/^(?:function|const) ([A-Z][A-Za-z_]*)/gm, function (_, n) { if (names.indexOf(n) < 0) names.push(n); });
    var code = Babel.transform(src, { presets: ['react'] }).code;
    ns = new Function('React', code + '\nreturn {' + names.join(',') + '};')(window.React);
    window.PraxisDS = ns;
  } catch (e) { console.error('ds-loader: falha ao compilar componentes', e); ns = {}; } }
  window.DS = ns;
})();
