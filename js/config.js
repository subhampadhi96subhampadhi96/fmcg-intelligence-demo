"use strict";

const fmcgConfig = {
  name: "FMCG Intelligence",
  market: "India",
  segment: "Healthy snacks",
  currency: "INR",
  locale: "en-IN",
  rules: { priceGap: 20, band: [100, 150], promo: 20 },
  categories: ["Roasted makhana", "Mixed nuts", "Trail mix", "Roasted chana"]
};

if (typeof module !== "undefined") module.exports = fmcgConfig;
else window.fmcgConfig = fmcgConfig;
