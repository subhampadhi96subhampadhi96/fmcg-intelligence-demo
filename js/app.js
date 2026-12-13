"use strict";

(() => {
  const E = Intelligence;
  const config = window.fmcgConfig;
  const V = createViews(E,config);
  const {esc,icon,choice,date} = V;
  const $ = selector => document.querySelector(selector);
  const nav = [...document.querySelectorAll("nav a")];
  const dimensions = {category:"Categories",brand:"Brands",channel:"Channels",observed_at:"Dates"};
  const demo = E.readCSV(window.demoCSV,config.categories);
  const sort = {key:"observed_at",dir:-1};
  let rows, filter, page, findings, visible, showFilters, isDemo, pageIndex = 0;
  const pageSize = 25;

  function setData(data, demoMode) {
    rows = data;
    isDemo = demoMode;
    const latest = E.sortRows(rows,"week",-1)[0];
    filter = {week:latest.week, data_status:latest.data_status};
    pageIndex = 0;
    showFilters = false;
  }

  function status() {
    const n = rows.filter(r=>r.data_status==="synthetic").length;
    $("#data-status").textContent = n ? (n===rows.length?"Illustrative demo data":"Illustrative demo data included"):"Imported public listings";
    $("#data-status").classList.toggle("public",!n);
  }

  function controls() {
    const methods = page==="methodology";
    const explorer = page==="explorer";
    const periods = E.group(rows,["week","data_status"]).map(g=>g[0])
      .sort((a,b)=>b.week.localeCompare(a.week));
    const mixed = E.unique(rows,"data_status").length>1;
    const options = periods.map(r=>choice(r.week+"|"+r.data_status,
      V.period(r.week)+(mixed?" · "+r.data_status:""),filter.week+"|"+filter.data_status));
    const active = Object.keys(dimensions).filter(k=>filter[k]).length;
    const opened = showFilters || explorer;
    $("#tools").innerHTML = methods ? "" : `<div class="period">
      ${icon("calendar")}<select id="period" aria-label="Observation week and origin">${options.join("")}</select>${icon("down")}</div>
      ${explorer ? `<button class="btn primary" data-action="export">${icon("download")} Export CSV</button>` :
      `<button class="btn ${active?"active":""}" data-action="filters" aria-expanded="${opened}" aria-controls="filters">${icon("filter")} Filters${active?" ("+active+")":""}</button>`}`;
    $("#filters").hidden = methods || !opened;
    if (methods || !opened) { $("#filters").innerHTML = ""; return; }
    const weekly = E.filterRows(rows,{week:filter.week,data_status:filter.data_status});
    const selects = Object.entries(dimensions).map(([key,label])=>{
      const options = E.unique(weekly,key).sort().map(v=>choice(v,key==="observed_at"?date(v,false):v,filter[key]));
      return `<select data-field="${key}" aria-label="${label}"><option value="">All ${label.toLowerCase()}</option>${options.join("")}</select>`;
    });
    $("#filters").innerHTML = `${explorer?`<div class="search">${icon("search")}<input type="search" id="search" placeholder="Search products, brands, IDs…" aria-label="Search listings" value="${esc(filter.query||"")}"></div>`:""}
      ${selects.join("")}<button data-action="clear" class="link">Reset</button>`;
  }

  function explorerView() {
    const download = $('[data-action="export"]');
    download.disabled = !visible.length;
    if (!visible.length) return V.noRows;
    const start = pageIndex*pageSize;
    const end = Math.min(start+pageSize,visible.length);
    return `<section class="panel grid-panel"><div class="between panel-head">
      <h2 aria-live="polite">${V.count(visible.length)}</h2>
      <div class="pager"><button class="btn" data-action="prev" ${start?"":"disabled"} aria-label="Previous page">‹</button>
      ${start+1}–${end} of ${visible.length}
      <button class="btn" data-action="next" ${end===visible.length?"disabled":""} aria-label="Next page">›</button></div>
      </div>${V.table(visible.slice(start,end),"explorer",sort)}</section>
      <p class="note">Selling and MRP are pack prices. N/A indicates missing MRP. Export includes all matching rows in the original CSV format.</p>`;
  }

  function content() {
    const filtered = E.filterRows(rows,{...filter,query:page==="explorer"?filter.query:""});
    visible = E.sortRows(filtered,sort.key,sort.dir);
    const latest = E.unique(filtered,"observed_at").sort().at(-1);
    const subtitles = {
      overview:"No observations in this selection",
      explorer:"Compare products, pack sizes and promotions.",
      prices:"Unit prices use selling price. Bar scales vary by category.",
      opportunities:"Rule-based findings for the selected listings.",
      methodology:"Manage observations and review calculation rules."
    };
    if (page==="overview" && latest) {
      const n = E.unique(filtered,"channel").length;
      subtitles.overview = "Last observed "+date(latest)+"  ·  "+n+" channel"+(n===1?"":"s");
    }
    $("#description").textContent = subtitles[page];
    const view = $("#view");
    if (page==="methodology") view.innerHTML = V.methodology(rows,isDemo);
    else if (page==="explorer") view.innerHTML = explorerView();
    else if (page==="prices") view.innerHTML = V.prices(filtered);
    else {
      findings = E.findings(filtered,config.rules);
      view.innerHTML = page==="overview"?V.overview(filtered,findings):filtered.length?V.cards(findings,true):V.noRows;
    }
  }

  function menu(open) {
    $("#menu").setAttribute("aria-expanded",String(open));
    $("aside").classList.toggle("menu-open",open);
  }

  function render(moveFocus=false) {
    const link = nav.find(a=>a.hash===location.hash) || nav[0];
    page = link.hash.slice(1);
    if (page !== "explorer") filter.query = "";
    for (const a of nav) {
      if (a===link) a.setAttribute("aria-current","page");
      else a.removeAttribute("aria-current");
    }
    menu(false);
    document.title = link.textContent+" | "+config.name;
    $("h1").textContent = link.textContent;
    status();
    controls();
    content();
    if (moveFocus) {
      $("#evidence").close();
      $("#content").focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }

  function saveCSV() {
    const file = new Blob(["\uFEFF",E.writeCSV(visible)],{type:"text/csv;charset=utf-8"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "listings-"+filter.data_status+"-"+filter.week+".csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }

  async function importFile(input) {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    const feedback = $("#feedback");
    function fail(errors) {
      feedback.className = "error";
      feedback.innerHTML = `<b>Import cancelled · ${errors.length} issue(s)</b>
        <ul>${errors.slice(0,8).map(msg=>`<li>${esc(msg)}</li>`).join("")}</ul>
        ${errors.length>8?"First 8 shown. ":""}Correct the file and try again. The current data is unchanged.`;
    }
    if (file.size>2000000) return fail(["Choose a file no larger than 2 MB."]);
    let text;
    try { text = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()); }
    catch { return fail(["Cannot read this file. Save as UTF-8 CSV."]); }
    if (!input.isConnected) return;
    const result = E.readCSV(text,config.categories);
    if (result.errors.length) return fail(result.errors);
    setData(result.rows,false);
    render();
    $("#feedback").className = "success";
    $("#feedback").innerHTML = `Imported ${V.count(rows.length)}. The latest week is selected.
      <a class="link" href="#overview">View overview ${icon("arrow")}</a>`;
  }

  document.addEventListener("change",event=>{
    const input = event.target;
    if (input.id==="upload") return importFile(input);
    if (input.id==="period") {
      const [week,data_status] = input.value.split("|");
      filter = {week,data_status};
      pageIndex = 0;
      render();
      $("#period").focus();
    } else if (input.dataset.field) {
      filter[input.dataset.field] = input.value;
      pageIndex = 0;
      content();
    }
  });
  document.addEventListener("input",event=>{
    if (event.target.id!=="search") return;
    filter.query = event.target.value;
    pageIndex = 0;
    content();
  });

  document.addEventListener("click",event=>{
    const target = event.target.closest("button,a");
    if (!target) return;
    const {action,evidence,category,sort:key} = target.dataset;
    if (target.matches(".skip")) {
      event.preventDefault();
      $("#content").focus();
    }
    if (target.id==="menu") menu(target.getAttribute("aria-expanded")!=="true");
    if (target.closest("nav")) menu(false);
    if (category) filter.category = category;
    if (evidence !== undefined) {
      const modal = $("#evidence");
      modal.innerHTML = V.evidence(findings[Number(evidence)]);
      modal.showModal();
      modal.scrollTop = 0;
    }
    if (key) {
      const offset = $(".scroll").scrollLeft;
      sort.dir = sort.key===key ? -sort.dir : 1;
      sort.key = key;
      pageIndex = 0;
      content();
      $(".scroll").scrollLeft = offset;
      $('[data-sort="'+key+'"]').focus({preventScroll:true});
    }
    if (action==="filters") {
      showFilters = !showFilters;
      controls();
      $('[data-action="filters"]').focus();
    }
    if (action==="clear") {
      filter = {week:filter.week,data_status:filter.data_status};
      pageIndex = 0;
      render(true);
    }
    if (action==="next" || action==="prev") {
      pageIndex += action==="next"?1:-1;
      content();
      $(".scroll").focus({preventScroll:true});
    }
    if (action==="export") saveCSV();
    if (action==="import") $("#upload").click();
    if (action==="restore") {
      setData(demo.rows,true);
      render();
    }
  });
  $("#evidence").addEventListener("close",event=>{
    if (!event.target.open) event.target.replaceChildren();
  });
  window.addEventListener("hashchange",()=>{
    pageIndex = 0;
    render(true);
  });

  $("#brand").textContent = config.name;
  $(".sidebar-foot span").textContent = config.segment+" · "+config.market;
  $("#scope").innerHTML = icon("globe")+esc(config.market)+"<span>/</span>"+esc(config.segment)+"<span>/</span>"+esc(config.currency);
  if (demo.errors.length) {
    $("#view").textContent = "Cannot open demo. "+demo.errors[0];
    return;
  }
  setData(demo.rows,true);
  render();
})();
