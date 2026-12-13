"use strict";

const Intelligence = (() => {
  const fields = "observation_id brand product category pack_g mrp_inr selling_price_inr channel source_url observed_at data_status".split(" ");
  const valid = n => Number.isFinite(n) && n > 0;
  const unitPrice = (price, grams) => valid(price) && valid(grams) ? price / grams * 100 : null;
  const discount = (price, mrp) => valid(mrp) && valid(price) && price <= mrp ? (mrp - price) / mrp * 100 : null;
  const unique = (rows, key) => [...new Set(rows.map(row => row[key]))];
  function median(values) {
    const sorted = values.filter(Number.isFinite).sort((a,b) => a-b);
    const i = Math.floor(sorted.length / 2);
    if (!sorted.length) return null;
    return sorted.length % 2 ? sorted[i] : (sorted[i-1] + sorted[i]) / 2;
  }

  function weekStart(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const d = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(+d) || d.toISOString().slice(0,10) !== date) return null;
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0,10);
  }

  // Keep physical line numbers even for multiline quoted records.
  function parseCSV(text) {
    const input = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const records = [];
    let line = 1, start = 1, cells = [], value = "", quoted = false, closed = false;
    for (let i=0; i<=input.length; i++) {
      const c = i === input.length ? "\n" : input[i];
      if (quoted) {
        if (c === '"') {
          if (input[i+1] === '"') { value += '"'; i++; }
          else { quoted = false; closed = true; }
        } else {
          value += c;
          if (c === "\n") line++;
        }
        continue;
      }
      if (c === "," || c === "\n") {
        cells.push(value.trim());
        closed = false;
        value = "";
        if (c === "\n") {
          if (cells.length > 1 || cells[0]) records.push({ line:start, cells });
          start = ++line;
          cells = [];
        }
      } else if (closed || (c === '"' && value)) {
        throw new Error("Line " + line + " has an unexpected character near a quote.");
      } else if (c === '"') quoted = true;
      else value += c;
    }
    if (quoted) throw new Error("Line " + start + " has an unclosed quoted field.");
    return records;
  }

  function publicURL(value) {
    if (!/^https?:\/\/[^\s]+$/i.test(value)) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname && !url.username && !url.password);
    } catch { return false; }
  }

  function readCSV(text, categories, today = new Date().toLocaleDateString("sv-SE")) {
    let records;
    try { records = parseCSV(text); }
    catch (error) { return {rows:[], errors:[error.message]}; }
    const headers = records.shift()?.cells || [];
    const missing = fields.filter(f => !headers.includes(f));
    if (missing.length || headers.length !== fields.length) {
      return {rows:[], errors:[missing.length ? "Missing columns: " + missing.join(", ") : "Unexpected or repeated columns. Use the template."]};
    }
    if (!records.length) return {rows:[], errors:["Add at least one observation below the header."]};
    const rows = [], errors = [], seen = new Set();
    for (const {cells,line} of records) {
      const fail = message => errors.push("Line " + line + " · " + message);
      if (cells.length !== fields.length) {
        fail("Expected 11 columns, found " + cells.length + ". Check commas and quotes.");
        continue;
      }
      const row = Object.fromEntries(headers.map((key,i) => [key,cells[i]]));
      for (const field of ["observation_id","brand","product","category","channel"]) {
        if (!row[field]) fail(field + " is required.");
        else if (/^[=+@\-\t\r\n]/.test(row[field])) fail(field + " cannot begin with a spreadsheet operator.");
      }
      if (seen.has(row.observation_id)) fail("Duplicate observation_id " + row.observation_id + ".");
      seen.add(row.observation_id);
      if (!categories.includes(row.category)) fail("Unknown category. Choose " + categories.join(", ") + ".");
      const week = weekStart(row.observed_at);
      if (!week || row.observed_at > today) fail("observed_at must be a real date through today (YYYY-MM-DD).");
      if (!["synthetic","public"].includes(row.data_status)) fail("data_status must be synthetic or public.");
      if (row.data_status === "public" && !publicURL(row.source_url)) fail("Public listings require a valid HTTP or HTTPS source_url.");
      if (row.data_status === "synthetic" && row.source_url) fail("Leave source_url blank for synthetic listings.");
      for (const key of ["pack_g","mrp_inr","selling_price_inr"]) {
        const raw = row[key];
        if (key === "mrp_inr" && !raw) { row[key] = null; continue; }
        const format = key === "pack_g" ? /^\d{1,9}(\.\d{1,3})?$/ : /^\d{1,9}(\.\d{1,2})?$/;
        if (!format.test(raw) || !valid(Number(raw))) fail(key + " must be positive, with up to 9 digits and " + (key === "pack_g" ? "3" : "2") + " decimal places.");
        row[key] = Number(raw);
      }
      const {selling_price_inr:price, mrp_inr:mrp, pack_g:grams} = row;
      if (mrp !== null && price > mrp) fail("Selling price cannot exceed MRP.");
      rows.push({...row, unit:unitPrice(price,grams), off:discount(price,mrp), week});
    }
    return {rows:errors.length ? [] : rows, errors};
  }

  function writeCSV(rows) {
    const encode = v => '"' + String(v ?? "").replaceAll('"','""') + '"';
    return [fields.join(","), ...rows.map(row => fields.map(f => encode(row[f])).join(","))].join("\r\n") + "\r\n";
  }

  function filterRows(rows, filter) {
    const query = (filter.query || "").trim().toLowerCase();
    return rows.filter(row => {
      for (const key of ["brand","category","channel","data_status","week","observed_at"]) {
        if (filter[key] && row[key] !== filter[key]) return false;
      }
      return !query || [row.product,row.brand,row.category,row.observation_id,row.channel].some(s => s.toLowerCase().includes(query));
    });
  }

  function sortRows(rows, key, direction = 1) {
    return [...rows].sort((a,b) => {
      const x = a[key], y = b[key];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return direction * (typeof x === "number" ? x-y : x.localeCompare(y,"en",{numeric:true}));
    });
  }

  function group(rows, keys) {
    const buckets = new Map();
    for (const row of rows) {
      const k = JSON.stringify(keys.map(key => row[key]));
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(row);
    }
    return Array.from(buckets.values());
  }

  function summaries(rows, splitPack = false) {
    const keys = ["data_status","week","category"];
    if (splitPack) keys.push("pack_g");
    return group(rows.filter(r => valid(r.unit)), keys).map(items => {
      const prices = items.map(r => r.unit);
      const {data_status,week,category,pack_g} = items[0];
      return {data_status,week,category,pack:splitPack ? pack_g : null, items,
        min:Math.min(...prices), median:median(prices), max:Math.max(...prices)};
    });
  }

  // Each finding carries the complete denominator for the statement it supports.
  function findings(rows, rules) {
    const result = [];
    for (const {category,items} of summaries(rows)) {
      function add(type, score, evidence, details) {
        const brands = unique(evidence, "brand").length;
        const channels = unique(evidence, "channel").length;
        if (brands < 2) return;
        const confidence = brands >= 3 && channels >= 2 && evidence.length >= 5 ? "Moderate" : "Low";
        result.push({type,score,category,evidence,confidence,brands,channels,...details});
      }
      for (const {pack,min,max,items:peers} of summaries(items,true)) {
        const spread = (max - min) / min * 100;
        if (spread + 1e-9 >= rules.priceGap) {
          add("price",spread,sortRows(peers,"unit"),{pack,min,max,spread});
        }
      }
      const [lower,upper] = rules.band;
      if (items.some(r => r.pack_g < lower) && items.some(r => r.pack_g >= upper) &&
          !items.some(r => r.pack_g >= lower && r.pack_g < upper)) {
        const sizes = items.map(r => r.pack_g);
        add("pack", items.length, sortRows(items,"pack_g"), {lower,upper,
          below:Math.max(...sizes.filter(size=>size<lower)),
          above:Math.min(...sizes.filter(size=>size>=upper))});
      }
      const known = items.filter(r => r.off != null);
      const deals = known.filter(r => r.off + 1e-9 >= rules.promo);
      if (deals.length >= 2 && deals.length * 2 >= known.length) {
        add("promo",deals.length,sortRows(known,"off",-1),{count:deals.length,threshold:rules.promo});
      }
    }
    // Lead with one example of each available rule before repeating a rule.
    const groups = ["price","pack","promo"].map(type =>
      result.filter(r => r.type === type).sort((a,b) => b.score-a.score));
    return groups.map(g => g[0]).filter(Boolean).concat(groups.flatMap(g => g.slice(1)));
  }

  return { fields,unitPrice,discount,median,weekStart,readCSV,writeCSV,unique,
    filterRows,sortRows,group,summaries,findings };
})();

if (typeof module !== "undefined") module.exports = Intelligence;
