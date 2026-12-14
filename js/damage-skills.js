/* Which skills of a set the Damage calculator (damage.html, js/damage.js) counts, and how: the Set builder's "Damage"
   button (js/set-builder.js) turns the set's active skills into the calculator's address with it.

   Skill names are the game's (data/armor/rules.json "skills", as the Set builder shows them). The calculator models
   the skills of hvmhfz_re docs/weapons.md sections 4-5 (data/weapons/index.json "skills"): Critical Eye +1..+5,
   Charge Attack Up+1/+2, Adrenaline+2 and Worry, Starving Wolf+2, Fencing+2, the weapon technique of the weapon's
   type (its names in data/weapons/<type>.json "tech"), and Ceaseless, whose level rises while you keep hitting (so
   the player sets it). NOT_YET lists the skills known to change a blademaster's damage that it does not model; any
   other skill of the set is left out without a word (defence, resistances, gathering and the like).

   HvDamageSkills.fromSkills(names, tech) -> {params: {eye, charge, mult, wolf, fence, tech}, counted: [names],
     byHand: [names], notCounted: [names]}     tech: [{level, name}] of the weapon's type
   HvDamageSkills.query(r) -> "eye=3&fence=1&..." (the calculator's address parameters for params) */
(function (root) {
  "use strict";

  var NOT_YET = [
    /^Attack Up /, /^Strong Attack\+\d$/, /^Elemental Attack (Up|Down)$/, /^(Fire|Water|Thunder|Ice|Dragon) Attack \((Small|Large)\)$/,
    /^(Fire|Water|Thunder|Ice|Dragon) Sword\+\d$/, /^Status Attack Up$/, /^Weakness Exploit$/, /^Issen\+\d$/, /^Crit Conversion$/,
    /^Furious$/, /^Rush$/, /^Stylish Assault$/, /^Combat Supremacy$/, /^Sharpness\+1$/, /^Blunt Edge$/, /^Thunder Clad$/,
    /^Ice Age$/, /^Elemental Exploit$/, /^Starving Wolf\+1$/, /^Fencing\+1$/, /^Adrenaline\+1$/,
    // Zenith skills (lit ones; the Set builder passes them with the active skills)
    /^(C\. Conversion|S\. Assault|Thunder Clad|Ice Age|Ceaseless|Rush) Up/
  ];

  function fromSkills(names, tech) {
    var out = { params: {}, counted: [], byHand: [], notCounted: [] };
    (names || []).forEach(function (n) {
      var m, p = out.params, hit = true;
      if ((m = /^Critical Eye \+([1-5])$/.exec(n))) p.eye = Math.max(p.eye || 0, Number(m[1]));
      else if ((m = /^Charge Attack Up\+([12])$/.exec(n))) p.charge = Math.max(p.charge || 0, Number(m[1]));
      else if (n === "Adrenaline+2") p.mult = "adr";
      else if (n === "Worry") { if (p.mult !== "adr") p.mult = "worry"; }
      else if (n === "Starving Wolf+2") p.wolf = 1;
      else if (n === "Fencing+2") p.fence = 1;
      else {
        var t = (tech || []).filter(function (x) { return x.name === n; })[0];
        if (t) p.tech = Math.max(p.tech || 0, t.level);
        else hit = false;
      }
      if (hit) out.counted.push(n);
      else if (n === "Ceaseless") out.byHand.push(n);
      else if (NOT_YET.some(function (re) { return re.test(n); }) || /Tech|【/.test(n)) out.notCounted.push(n);
    });
    return out;
  }

  function query(r) {
    var keys = ["eye", "charge", "mult", "wolf", "fence", "tech"];
    return keys.filter(function (k) { return r.params[k]; }).map(function (k) { return k + "=" + r.params[k]; }).join("&");
  }

  var api = { fromSkills: fromSkills, query: query, NOT_YET: NOT_YET };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HvDamageSkills = api;
})(this);
