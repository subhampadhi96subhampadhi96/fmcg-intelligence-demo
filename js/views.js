"use strict";

function createViews(E, config) {
  const paths = {
    bars:"M4 20V10m8 10V4m8 16v-6",
    stack:"m3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
    tag:"M3 3h9l10 10-9 9L3 12zM8 8h.1",
    shop:"M4 12v9h16v-9M3 11l2-8h14l2 8c0 3-6 3-6 0 0 3-6 3-6 0 0 3-6 3-6 0zM10 21v-5h4v5",
    box:"m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5",
    calendar:"M3 5h18v16H3zM7 3v4m10-4v4M3 10h18",
    filter:"M3 7h4m4 0h10M7 5h4v4H7zM3 17h10m4 0h4m-8-2h4v4h-4z",
    arrow:"M3 12h17m-6-6 6 6-6 6",
    open:"M6 18 18 6M7 6h11v11",
    cross:"M6 6l12 12M18 6 6 18",
    price:"M3 16l6-6 4 4 8-9m-7 0h7v7",
    pack:"m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10",
    promo:"M5 19 19 5M7 4a3 3 0 1 0 .01 0M17 14a3 3 0 1 0 .01 0",
    download:"M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6",
    search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
    down:"m6 9 6 6 6-6",
    globe:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20m-10-10q-9 10 0 20 9-10 0-20",
  };
  const icon = key => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
  const esc = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const formatter = new Intl.NumberFormat(config.locale, {
    style:"currency", currency:config.currency, minimumFractionDigits:0, maximumFractionDigits:2
  });
  const cash = v => v == null ? "N/A" : formatter.format(v);
  const percent = v => v == null ? "N/A" : Number(v.toFixed(1)) + "%";
  const date = (iso,year=true) => new Date(iso+"T00:00:00Z").toLocaleDateString(config.locale,
    {day:"numeric",month:"short",year:year?"numeric":undefined,timeZone:"UTC"});
  function period(week) {
    const end = new Date(week+"T00:00:00Z");
    end.setUTCDate(end.getUTCDate()+6);
    const last = end.toISOString().slice(0,10);
    const first = week.slice(0,7) === last.slice(0,7) ? Number(week.slice(8)) : date(week,!last.startsWith(week.slice(0,4)));
    return first+" – "+date(last);
  }
  const count = n => n + (n === 1 ? " listing" : " listings");
  const colors = ["#078778","#475d97","#e8a648","#bc6377","#789b49","#8363aa"];
  const choice = (value,label,selected) => `<option value="${esc(value)}" ${value===selected?"selected":""}>${esc(label)}</option>`;
  const noRows = `<div class="panel empty"><h2>No listings match</h2><p>Try a different search or clear the filters.</p>
    <button data-action="clear" class="btn primary">Clear filters</button></div>`;

  function breakdown(rows) {
    const buckets = E.group(rows,["channel"]).sort((a,b)=>b.length-a.length);
    let start = 0;
    const stops = buckets.map((items,i) => {
      const from = start;
      start += items.length / rows.length * 100;
      return colors[i%colors.length]+" "+from+"% "+start+"%";
    });
    return `<section class="panel chart"><h2>Channel coverage</h2>
      <p>Share of observed listings</p><div class="breakdown">
        <div class="donut" style="background:conic-gradient(${stops.join(",")})" aria-hidden="true">
          <div><strong>${rows.length}</strong>${rows.length===1?"Listing":"Listings"}</div>
        </div>
        <ul class="legend">${buckets.map((items,i)=>`<li><span style="--swatch:${colors[i%colors.length]}"></span>
          ${esc(items[0].channel)}<b>${items.length}</b></li>`).join("")}</ul>
      </div></section>`;
  }

  function medianChart(rows) {
    const groups = E.summaries(rows).sort((a,b)=>b.median-a.median);
    const ceiling = groups[0].median * 1.06;
    return `<section class="panel chart">
      <div class="between"><h2>Median price</h2><a class="link" href="#prices">Compare ${icon("arrow")}</a></div>
      <p>Selling price per 100 g, by category</p>
      <div class="bars">${groups.map(s=>`<div class="bar-row">
        <span>${esc(s.category)}</span><div class="bar-track"><div style="width:${s.median/ceiling*100}%"></div></div>
        <b>${cash(s.median)}</b></div>`).join("")}</div>
    </section>`;
  }

  function overview(rows, findings) {
    if (!rows.length) return noRows;
    const prices = rows.map(r=>r.selling_price_inr);
    const metrics = [
      ["stack","Observations",rows.length],["shop","Tracked brands",E.unique(rows,"brand").length],
      ["box","Categories",E.unique(rows,"category").length],
      ["tag","Pack price range",cash(Math.min(...prices))+"–"+cash(Math.max(...prices))]
    ];
    return `<div class="metrics">${metrics.map(([key,label,num])=>`<div class="panel metric">
      <span class="tile ${key}">${icon(key)}</span><div><p>${label}</p><strong>${num}</strong></div>
    </div>`).join("")}</div>
    <div class="charts">${medianChart(rows)}${breakdown(rows)}</div>
    <div class="between section-title"><h2>Opportunities to investigate</h2><a class="link" href="#opportunities">View all (${findings.length}) ${icon("arrow")}</a></div>
    ${cards(findings.slice(0,3))}
    <section class="panel grid-panel"><div class="between panel-head"><h2>Recent observations</h2>
      <a href="#explorer" class="link">Explore listings ${icon("arrow")}</a></div>
      ${table(E.sortRows(rows,"observed_at",-1).slice(0,5),"recent")}</section>`;
  }

  function describe(f) {
    if (f.type==="price") return {
      label:"Price spread",title:percent(f.spread)+" spread on "+f.pack+" g packs",
      detail:`The highest price per 100 g (${cash(f.max)}) is ${percent(f.spread)} above the lowest (${cash(f.min)}) at the same pack weight.`,
      assumption:"Flavour, grade, pack format and channel may explain part of the difference.",
      next:"Compare the two endpoints in the same channel and check ingredients and promotion dates before considering a price change."
    };
    if (f.type==="pack") return {
      label:"Pack size gap",title:`Packs jump from ${f.below} g to ${f.above} g`,
      detail:`The selection includes smaller and larger packs, with no listings in the ${f.lower} g to under ${f.upper} g band.`,
      assumption:"The missing weight band could reflect the channels or dates selected. It does not establish unmet demand.",
      next:`Check a ${(f.lower+f.upper)/2} g pack against more retailer assortments and interview buyers about portion size.`
    };
    return {
      label:"Promotions", title:`${f.count} of ${f.evidence.length} at ${f.threshold}% off or more`,
      detail:`${f.count} of ${f.evidence.length} listings with a known MRP meet the ${f.threshold}% discount threshold.`,
      assumption:"MRP is a reference price. A markdown alone cannot establish a temporary promotion or an increase in sales.",
      next:"Check these listings again next week to distinguish routine markdowns from short campaigns."
    };
  }

  function cards(findings,expanded=false) {
    if (!findings.length) return `<div class="panel empty"><h3>No rules triggered</h3><p>Findings need at least two brands and comparable listings in the selection.</p></div>`;
    return `<div class="cards ${expanded?"expanded":""}">${findings.map((f,i)=>{
      const d = describe(f);
      const head = `<span class="flag ${f.type}">${icon(f.type)} ${d.label}</span>`;
      const foot = `${esc(f.category)} · ${count(f.evidence.length)}`;
      if (!expanded) return `<button data-evidence="${i}" class="panel teaser">
        <span class="between">${head}${icon("open")}</span>
        <strong>${d.title}</strong><span class="sub">${foot}</span>
        <span class="sr">View evidence</span></button>`;
      return `<article class="panel finding"><div class="between">${head}<span class="sub">${foot}</span></div>
        <h2>${d.title}</h2><p>${d.detail}</p>
        <div class="analysis"><div><h3>Assumption to check</h3><p>${d.assumption}</p></div>
        <div><h3>Next investigation</h3><p>${d.next}</p></div></div>
        <div class="between"><span class="sub">${f.confidence} confidence · ${f.brands} brands</span>
        <button class="link" data-evidence="${i}">View evidence ${icon("arrow")}</button></div></article>`;
    }).join("")}</div>`;
  }

  function evidence(f) {
    const d = describe(f);
    return `<div class="between"><span class="flag ${f.type}">${icon(f.type)} ${d.label}</span>
      <form method="dialog"><button class="btn" aria-label="Close evidence" autofocus>${icon("cross")}</button></form></div>
      <h2 id="evidence-title">${d.title}</h2><p>${esc(f.category)} · ${period(f.evidence[0].week)} · ${f.evidence[0].data_status==="synthetic"?"Illustrative demo data":"Public listings"}</p>
      <p>${d.detail}</p><p><b>${f.confidence} confidence</b> · ${count(f.evidence.length)} across ${f.brands} brands and ${f.channels} channel${f.channels===1?"":"s"}.</p>
      <div class="analysis"><div><h3>Assumption to check</h3><p>${d.assumption}</p></div><div><h3>Next investigation</h3><p>${d.next}</p></div></div>
      <h3>Supporting observations</h3>${table(f.evidence,"evidence")}`;
  }

  function table(rows, mode, sort = {}) {
    const recent = mode === "recent";
    const columns = [
      ["product","Product"],["brand","Brand"],["category","Category"],["pack_g","Pack"],
      ["mrp_inr","MRP"],["selling_price_inr","Selling"],["unit","Per 100 g"],["off","Discount"],
      ["channel","Channel"],["observed_at","Observed"],["source_url","Source"]
    ].filter(([key]) => !recent || !["mrp_inr","source_url","channel"].includes(key));
    function header([key,label]) {
      if (mode !== "explorer") return `<th scope="col">${label}</th>`;
      const active = sort.key === key;
      const aria = active ? ' aria-sort="' + (sort.dir>0?"ascending":"descending") + '"' : "";
      return `<th scope="col"${aria}><button data-sort="${key}">${label} <span aria-hidden="true">${active ? (sort.dir>0?"↑":"↓") : "↕"}</span></button></th>`;
    }
    function cell(r,key) {
      switch (key) {
        case "product": return `<b>${esc(r.product)}</b>${recent?"":`<small>${esc(r.observation_id)}</small>`}`;
        case "pack_g": return r.pack_g+" g";
        case "mrp_inr": case "unit": return cash(r[key]);
        case "selling_price_inr": return "<b>"+cash(r[key])+"</b>";
        case "off": return r.off>0 ? `<span class="deal">${percent(r.off)}</span>` : percent(r.off);
        case "observed_at": return date(r[key],!recent);
        case "source_url": return r.source_url ? `<a class="link" href="${esc(r.source_url)}" target="_blank" rel="noopener noreferrer">Source ${icon("open")}</a>` : "Synthetic";
        default: return esc(r[key]);
      }
    }
    return `<div class="scroll" tabindex="0" role="region" aria-label="Product observations">
      <table><thead><tr>${columns.map(header).join("")}</tr></thead>
      <tbody>${rows.map(r=>`<tr>${columns.map(([key])=>`<td class="col-${key}">${cell(r,key)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function prices(rows) {
    if (!rows.length) return noRows;
    return `<div class="price-list">${E.summaries(rows).map(group=>{
      const {category,items,min,max,median} = group;
      const packs = E.summaries(items,true).sort((a,b)=>a.pack-b.pack);
      return `<section class="panel price-panel">
        <div class="between"><h2>${esc(category)}</h2><a href="#explorer" data-category="${esc(category)}" class="link">${count(items.length)} ${icon("arrow")}</a></div>
        <div class="price-head"><div><p>Median / 100 g</p><strong>${cash(median)}</strong></div>
        <div><p>Range / 100 g</p><strong>${cash(min)} – ${cash(max)}</strong></div></div>
        <div class="pack-grid"><b>Pack</b><b>Listings</b><b>Median / 100 g</b>
          ${packs.map(s=>`<span>${s.pack} g</span><span>${s.items.length}</span>
            <div class="pack-bar"><div class="bar-track"><div style="width:${s.median/max*100}%"></div></div>
            <b>${cash(s.median)}</b></div>`).join("")}
        </div></section>`;
    }).join("")}</div>`;
  }

  function methodology(rows, isDemo) {
    const {priceGap,band,promo} = config.rules;
    const published = rows.filter(r=>r.data_status==="public").length;
    return `<div class="method">
      <section class="panel"><h2>Observation file</h2>
        <p>${count(rows.length)} · ${rows.length-published} synthetic · ${published} public</p>
        <p>${isDemo?"The demo uses fictional brands, prices and dates.":"The active file is held in this tab."} Importing replaces the active data after validation. Reload to restore the demo.</p>
        <div class="actions"><button class="btn primary" data-action="import">Import CSV</button>
          <input type="file" accept=".csv,text/csv" id="upload" hidden>
          <a class="btn" href="data/import-template.csv" download>Template ${icon("download")}</a>
          <a class="btn" href="data/observations.csv" download>Demo CSV ${icon("download")}</a>
          ${isDemo?"":'<button data-action="restore" class="btn">Restore demo</button>'}</div>
        <div id="feedback" role="status"></div>
        <h3>Format</h3><p>Choose a UTF-8 CSV up to 2 MB with the template’s eleven columns. Use unique observation IDs, positive grams and prices in ${esc(config.currency)}. Leave unavailable MRP blank. Use YYYY-MM-DD dates through today.</p>
        <p><b>Categories</b> · ${config.categories.map(esc).join(", ")}</p>
        <p>Set data_status to <b>public</b> and provide an HTTP or HTTPS source URL, or use <b>synthetic</b> and leave the URL blank. Check public sources manually. The app checks URL format only.</p>
      </section>
      <section class="panel"><h2>How to read the dashboard</h2>
        <h3>Coverage</h3><p>Each row is a listing on a date. Repeat observations count separately. Open the explorer for source links and dates. Listing counts cannot establish demand or market share.</p>
        <h3>Comparisons</h3><p>Prices use the same category, Monday–Sunday week and data type. Unit price is selling price divided by grams, multiplied by 100. The median is the middle value, or the mean of two middle values. Pack bars use each category’s maximum unit price.</p>
        <h3>Discounts</h3><p>Discount is (MRP − selling price) ÷ MRP × 100. N/A means no MRP was provided. The discount rule excludes these rows.</p>
      </section>
      <section class="panel rules"><h2>Opportunity rules</h2>
        <p>Findings need at least two brands. Confidence describes coverage within this sample. It is moderate with at least five listings, three brands and two channels, otherwise low.</p>
        <ul><li>At the same pack size, the highest unit price is at least ${priceGap}% above the lowest.</li>
        <li>There are packs below ${band[0]} g and at or above ${band[1]} g, but none in between.</li>
        <li>At least two listings and at least half of those with MRP show a discount of ${promo}% or more.</li></ul>
      </section></div>`;
  }

  return {icon,esc,cash,date,period,count,choice,noRows,overview,cards,evidence,table,prices,methodology};
}
