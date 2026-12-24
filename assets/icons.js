/* Inline icon set: 24x24, stroked with currentColor so icons follow the light and dark themes.
   Markup opts in with data-icon="name"; scripts use Icons.create(name). */
(function (root) {
  'use strict';
  const PATHS = {
    logo:'<path d="M12 2.200l8.500 4.900v9.800L12 21.800l-8.500-4.900V7.100z"/><path d="M15.300 8.600c-.6-1-1.800-1.600-3.300-1.600-1.900 0-3.200.9-3.200 2.400 0 3.300 6.700 1.700 6.700 5.100 0 1.600-1.400 2.600-3.500 2.600-1.700 0-3-.6-3.600-1.800"/>',
    // Document actions
    documents:'<path d="M8 3h8l4 4v10H8z"/><path d="M16 3v4h4"/><path d="M4 7v14h12"/>',
    open:'<path d="M3 19V5h6l2 3h8v3"/><path d="M3 19l3-8h16l-3 8z"/>',
    save:'<path d="M4 4h13l3 3v13H4z"/><path d="M8 4v5h7V4"/><path d="M7 20v-7h10v7"/>',
    share:'<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5.5" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="M8.3 10.8l7.4-4M8.3 13.2l7.4 4"/>',
    template:'<rect x="3" y="3" width="18" height="6" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><path d="M15 14h6M15 17.5h6M15 21h4"/>',
    eye:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
    eraser:'<path d="M8 20l-5-5L14 4l7 7-9 9z"/><path d="M8.5 9.5l7 7"/><path d="M12 20h9"/>',
    pdf:'<path d="M14 2H5v20h14V7z"/><path d="M14 2v5h5"/><path d="M12 10v7M9 14.5l3 3 3-3"/>',
    docx:'<path d="M14 2H5v20h14V7z"/><path d="M14 2v5h5"/><path d="M8 11.5l1.8 6 2.2-5 2.2 5 1.8-6"/>',
    html:'<path d="M14 2H5v20h14V7z"/><path d="M14 2v5h5"/><path d="M10.5 11.5L8 14.5l2.5 3M13.5 11.5l2.5 3-2.5 3"/>',
    star:'<path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"/>',
    // Formatting
    h1:'<path d="M3 5v14M12 5v14M3 12h9M17 10l3-2v11"/>',
    h2:'<path d="M3 5v14M11 5v14M3 12h8M15.5 10.5a2.8 2.8 0 0 1 5.4 1c0 2.6-5.4 4.2-5.4 7.5H21"/>',
    h3:'<path d="M3 5v14M11 5v14M3 12h8M15.5 9.2a2.7 2.7 0 1 1 2.6 4 2.9 2.9 0 1 1-2.9 4"/>',
    bold:'<path d="M7 4h6a4 4 0 0 1 0 8H7zM7 12h7.5a4 4 0 0 1 0 8H7z" stroke-width="2.6"/>',
    italic:'<path d="M10 4h8M6 20h8M14.5 4l-5 16"/>',
    strike:'<path d="M3 12h18"/><path d="M17 7.5C16.300 5.300 14.500 4 12 4 9 4 7 5.700 7 8c0 1.700 1 2.900 2.500 4M7 16.500C7.700 18.700 9.500 20 12 20c3 0 5-1.700 5-4 0-1.700-.8-3-2.200-4"/>',
    code:'<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
    quote:'<path d="M10 7H4v6h6zM10 11c0 3.500-1.500 5.500-4.500 6.500M20 7h-6v6h6zM20 11c0 3.500-1.500 5.500-4.500 6.500"/>',
    bullets:'<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.200" fill="currentColor"/><circle cx="4" cy="12" r="1.200" fill="currentColor"/><circle cx="4" cy="18" r="1.200" fill="currentColor"/>',
    numbered:'<path d="M10 6h11M10 12h11M10 18h11"/><path d="M3 5l2-1.500V9M3 15.500c.3-1.800 3.300-1.600 3.200.1C6.100 17 3 18.300 3 20h3.400"/>',
    link:'<path d="M10 14a4.500 4.500 0 0 0 6.400 0l3.700-3.700a4.500 4.500 0 0 0-6.400-6.400L12.500 5.100"/><path d="M14 10a4.500 4.500 0 0 0-6.400 0l-3.700 3.700a4.500 4.500 0 0 0 6.400 6.400l1.200-1.200"/>',
    image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.500" cy="9.500" r="1.700"/><path d="M3.500 18l5.500-5 4 3.500 3-2.500 5 4"/>',
    'image-link':'<path d="M21 11V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><circle cx="8.500" cy="9.500" r="1.700"/><path d="M3.500 17l4.500-4 3 2.500"/><path d="M17 15.500h-1a2.500 2.500 0 0 0 0 5h1M19.500 15.500h.500a2.500 2.500 0 0 1 0 5h-.5M16.500 18h3.500"/>',
    'code-block':'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9.500 9L6.500 12l3 3M14.500 9l3 3-3 3"/>',
    diagram:'<rect x="8.500" y="3" width="7" height="5" rx="1"/><rect x="2" y="16" width="7" height="5" rx="1"/><rect x="15" y="16" width="7" height="5" rx="1"/><path d="M12 8v4M5.500 16v-4h13v4"/>',
    table:'<rect x="3" y="4" width="18" height="16" rx="1.500"/><path d="M3 9.500h18M3 14.800h18M9.500 4v16"/>',
    rule:'<path d="M3 12h18"/><path d="M6 6h12M6 18h12" opacity=".35"/>',
    // Maths and exam papers
    math:'<path d="M18 7V4H6l7 8-7 8h12v-3"/>', marks:'<circle cx="12" cy="12" r="9"/><path d="M10 9.500l2.500-2V17M10 17h5"/>', space:'<path d="M4 4h16M4 20h16"/><path d="M12 7.500v9M9.500 10L12 7.500l2.500 2.500M9.500 14l2.500 2.500 2.500-2.500"/>',
    page:'<path d="M5 9V3h14v6M5 15v6h14v-6"/><path d="M2.500 12h3M8 12h3M13.500 12h3M19 12h2.500"/>', exam:'<path d="M5 3h14v18H5z"/><path d="M8.500 7.500h7M8.500 11h3.500"/><path d="M8.500 16l2 2 4.500-4.500"/>',
    flask:'<path d="M9 3h6M10 3v6L4.500 18.500A1.700 1.700 0 0 0 6 21h12a1.700 1.700 0 0 0 1.500-2.500L14 9V3"/><path d="M7.500 14.500h9"/>',
    atom:'<circle cx="12" cy="12" r="1.200"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(120 12 12)"/>',
    // Structure editor
    molecule:'<path d="M9 4.500l5.200 3v6L9 16.500l-5.200-3v-6z"/><path d="M14.200 13.500l3.600 2.100"/><circle cx="19.800" cy="16.800" r="2"/><path d="M9 7.200l3 1.700v3.400"/>',
    'rotate-left':'<path d="M4 9a8.500 8.500 0 1 1-.5 5"/><path d="M4 3.500V9h5.500"/>', 'rotate-right':'<path d="M20 9a8.500 8.500 0 1 0 .5 5"/><path d="M20 3.500V9h-5.500"/>',
    'flip-across':'<path d="M12 3v18" stroke-dasharray="3 2.500"/><path d="M9 7L3 17h6zM15 7l6 10h-6z"/>', 'flip-down':'<path d="M3 12h18" stroke-dasharray="3 2.500"/><path d="M7 9l10-6v6zM7 15l10 6v-6z"/>',
    // Table editor
    'row-above':'<rect x="3" y="12" width="18" height="8" rx="1"/><path d="M12 2.500v6M9 5.500h6"/>', 'row-below':'<rect x="3" y="4" width="18" height="8" rx="1"/><path d="M12 15.500v6M9 18.500h6"/>', 'row-delete':'<rect x="3" y="4" width="18" height="8" rx="1"/><path d="M9.500 16l5 5M14.500 16l-5 5"/>',
    'column-left':'<rect x="12" y="3" width="8" height="18" rx="1"/><path d="M2.500 12h6M5.500 9v6"/>', 'column-right':'<rect x="4" y="3" width="8" height="18" rx="1"/><path d="M15.500 12h6M18.500 9v6"/>', 'column-delete':'<rect x="4" y="3" width="8" height="18" rx="1"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>',
    'align-left':'<path d="M4 5h16M4 10h10M4 15h16M4 20h10"/>', 'align-center':'<path d="M4 5h16M7 10h10M4 15h16M7 20h10"/>', 'align-right':'<path d="M4 5h16M10 10h10M4 15h16M10 20h10"/>',
    'sort-up':'<path d="M7 20V5M3.500 8.500L7 5l3.500 3.500M14 6h3M14 12h5M14 18h7"/>', 'sort-down':'<path d="M7 4v15M3.500 15.500L7 19l3.500-3.500M14 6h7M14 12h5M14 18h3"/>',
    // Diagram types
    flowchart:'<rect x="3" y="3" width="8" height="5" rx="1"/><path d="M17 11.500l4 4-4 4-4-4z"/><path d="M7 8v7.500h6"/>',
    sequence:'<rect x="2" y="3" width="6" height="4" rx="1"/><rect x="16" y="3" width="6" height="4" rx="1"/><path d="M5 7v14M19 7v14M5 12h13M15.500 9.500L18 12l-2.500 2.500"/>',
    class:'<rect x="4" y="3" width="16" height="18" rx="1.500"/><path d="M4 8.500h16M4 14.500h16M7.500 11.500h6M7.500 17.800h8"/>',
    state:'<circle cx="4.500" cy="6" r="2" fill="currentColor"/><rect x="11" y="3" width="10" height="6" rx="3"/><rect x="3" y="15" width="10" height="6" rx="3"/><path d="M6.500 6H11M16 9v9h-3"/>',
    er:'<rect x="2" y="4" width="7" height="7" rx="1"/><rect x="15" y="13" width="7" height="7" rx="1"/><path d="M9 7.500h9.500V13M16 10.200l2.500 2.800 2.500-2.800"/>',
    gantt:'<path d="M3 3v18h18"/><path d="M7 7h7M10 12h8M7 17h6" stroke-width="3"/>',
    // Document templates
    skill:'<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9.500 4h5M2 13v3M22 13v3"/><circle cx="9" cy="13.500" r="1.100" fill="currentColor"/><circle cx="15" cy="13.500" r="1.100" fill="currentColor"/><path d="M9.500 17h5"/>',
    copilot:'<path d="M4 4h16v12H11l-5 4v-4H4z"/><path d="M9.500 8L7.500 10l2 2M14.500 8l2 2-2 2"/>',
    claude:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3.500 3L7 15M12.500 15.500H17"/>',
    blueprint:'<rect x="3" y="3" width="18" height="18" rx="1.500"/><path d="M3 8.500h18M8.500 8.500V21M12 12.500h6M12 16.500h4"/>',
    // General controls
    plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>', close:'<path d="M6 6l12 12M18 6L6 18"/>', check:'<path d="M4 12.500l5.500 5.500L20 6.500"/>',
    chevron:'<path d="M6 9l6 6 6-6"/>', copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H3V3h12v2"/>',
    trash:'<path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500L7 21h10l1-14.500M10 11v6M14 11v6"/>',
    pencil:'<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.500 6.500l4 4"/>', wand:'<path d="M4 20L15 9"/><path d="M17.500 2.500l.8 2.200 2.200.8-2.200.8-.8 2.200-.8-2.200-2.200-.8 2.200-.8zM8 3v3M6.500 4.500h3M20 13v3M18.500 14.500h3"/>',
    undo:'<path d="M8 5L3.500 9.500 8 14"/><path d="M4 9.500h10a5.500 5.500 0 0 1 0 11H9"/>', redo:'<path d="M16 5l4.500 4.500L16 14"/><path d="M20 9.500H10a5.500 5.500 0 0 0 0 11h5"/>',
    expand:'<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>', fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', download:'<path d="M12 3v12M7 10.500l5 5 5-5M4 20h16"/>',
    down:'<path d="M12 4v16M6 14l6 6 6-6"/>', up:'<path d="M12 20V4M6 10l6-6 6 6"/>', right:'<path d="M4 12h16M14 6l6 6-6 6"/>', left:'<path d="M20 12H4M10 6l-6 6 6 6"/>',
    swap:'<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>', group:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3.500 2.500"/><rect x="7" y="8" width="10" height="8" rx="1"/>',
    pointer:'<path d="M5 3l14 8-6 2-2.500 6z"/>',
    // Flowchart shapes
    'shape-rect':'<rect x="2.500" y="6" width="19" height="12"/>', 'shape-round':'<rect x="2.500" y="6" width="19" height="12" rx="3.500"/>', 'shape-stadium':'<rect x="2" y="7" width="20" height="10" rx="5"/>',
    'shape-diamond':'<path d="M12 2.500l9.500 9.500-9.500 9.500L2.500 12z"/>', 'shape-cylinder':'<ellipse cx="12" cy="5.500" rx="7.500" ry="2.800"/><path d="M4.500 5.500v13c0 1.500 3.400 2.800 7.500 2.800s7.500-1.300 7.500-2.800v-13"/>',
    'shape-subroutine':'<rect x="2.500" y="6" width="19" height="12"/><path d="M6 6v12M18 6v12"/>', 'shape-lean_r':'<path d="M7 6h15l-5 12H2z"/>', 'shape-lean_l':'<path d="M2 6h15l5 12H7z"/>',
    'shape-circle':'<circle cx="12" cy="12" r="8.500"/>', 'shape-doublecircle':'<circle cx="12" cy="12" r="9.500"/><circle cx="12" cy="12" r="6.500"/>', 'shape-hexagon':'<path d="M6.500 5.500h11L22 12l-4.500 6.500h-11L2 12z"/>',
    'shape-trapezoid':'<path d="M6.500 6h11L22 18H2z"/>', 'shape-inv_trapezoid':'<path d="M2 6h20l-4.500 12h-11z"/>', 'shape-flag':'<path d="M2 6h20v12H2l4.500-6z"/>',
    // State, class and sequence pieces
    start:'<circle cx="12" cy="12" r="6.500" fill="currentColor"/>', finish:'<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4" fill="currentColor"/>', fork:'<path d="M4 12h16" stroke-width="4"/><path d="M12 3v7M7 14v7M17 14v7"/>',
    interface:'<circle cx="12" cy="6.500" r="4"/><path d="M12 10.500V21M7 21h10"/>', abstract:'<rect x="4" y="3" width="16" height="18" rx="1.500" stroke-dasharray="3 2.500"/><path d="M4 9h16"/>', enum:'<rect x="4" y="3" width="16" height="18" rx="1.500"/><path d="M4 8.500h16M8 12h.1M11 12h6M8 15h.1M11 15h6M8 18h.1M11 18h6"/>',
    actor:'<circle cx="12" cy="5.500" r="3"/><path d="M12 8.500V15M6 11h12M12 15l-5 6M12 15l5 6"/>', message:'<path d="M3 12h17M15 7l5 5-5 5"/>', reply:'<path d="M21 12h-3M15 12h-3M9 12H4M9 7l-5 5 5 5"/>', async:'<path d="M3 12h17M15.500 7.500L20 12"/>',
    note:'<path d="M4 4h16v11l-5 5H4z"/><path d="M20 15h-5v5M8 9h8M8 13h4"/>', loop:'<path d="M4 11a8 8 0 0 1 14-4.500L20.500 9M20.500 4v5h-5M20 13a8 8 0 0 1-14 4.500L3.500 15M3.500 20v-5h5"/>',
    branch:'<path d="M3 12h5l5-6h8M8 12l5 6h8M18 3l3 3-3 3M18 15l3 3-3 3"/>', option:'<rect x="3" y="4" width="18" height="16" rx="1.500"/><path d="M3 9h6l2-2V4"/><path d="M7 14.500h10" stroke-dasharray="3 2"/>', parallel:'<path d="M4 7h15M15.500 3.500L19 7l-3.500 3.500M4 17h15M15.500 13.500L19 17l-3.500 3.500"/>'
  };
  const NS = 'http://www.w3.org/2000/svg';
  function create(name, size = 16) {
    const svg = document.createElementNS(NS, 'svg');
    const attributes = { viewBox:'0 0 24 24', width:size, height:size, fill:'none', stroke:'currentColor', 'stroke-width':1.9, 'stroke-linecap':'round', 'stroke-linejoin':'round', 'aria-hidden':'true', focusable:'false', class:'icon' };
    for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
    svg.innerHTML = PATHS[name] || '';
    return svg;
  }
  /* Puts the icon in front of an element's existing content, replacing any earlier icon. */
  function set(element, name) {
    element.querySelector(':scope > svg.icon')?.remove();
    element.prepend(create(name, Number(element.dataset.iconSize) || 16));
  }
  function apply(scope = document) { scope.querySelectorAll('[data-icon]').forEach(element => set(element, element.dataset.icon)); }
  root.Icons = Object.freeze({ create, set, apply, has:name => Object.hasOwn(PATHS, name) });
})(globalThis);
