// zk_bitlock_signatures_nn.js — Slice 1A: Modular Neural Network (mod 251) Key Engine & SVG Renderer
(function (global) {
  "use strict";

  const PRIME_MOD = 251;

  function createKeyPair() {
    const randInt = () => Math.floor(Math.random() * PRIME_MOD);
    const matrix = (rows, cols) => Array.from({ length: rows }, () => Array.from({ length: cols }, randInt));
    return {
      type: "NN",
      label: "Modular Neural Network (4 -> 4 -> 3, mod 251)",
      mod: PRIME_MOD,
      W1: matrix(4, 4),
      B1: Array.from({ length: 4 }, randInt),
      W2: matrix(3, 4),
      B2: Array.from({ length: 3 }, randInt)
    };
  }

  function serializeWitness(keyObj) {
    return `mod:${keyObj.mod};W1:${JSON.stringify(keyObj.W1)};B1:${JSON.stringify(keyObj.B1)};W2:${JSON.stringify(keyObj.W2)};B2:${JSON.stringify(keyObj.B2)}`;
  }

  function formatPreview(keyObj) {
    return `[Modular NN Private Matrices]\n${serializeWitness(keyObj)}`;
  }

  function renderSvg(svgEl, keyObj, strokeColor) {
    const layers = [4, 4, 3], xs = [45, 160, 275];
    let svg = "";
    const coords = layers.map((count, lIdx) =>
      Array.from({ length: count }, (_, nIdx) => ({
        x: xs[lIdx],
        y: (155 / (count + 1)) * (nIdx + 1)
      }))
    );
    for (let l = 0; l < coords.length - 1; l++) {
      coords[l].forEach((p1, j) => {
        coords[l + 1].forEach((p2, i) => {
          const w = l === 0 ? keyObj.W1[i][j] : keyObj.W2[i][j];
          const opacity = (0.2 + (w / PRIME_MOD) * 0.75).toFixed(2);
          svg += `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${strokeColor}" stroke-opacity="${opacity}" stroke-width="1.4"/>`;
        });
      });
    }
    coords.forEach((layer, lIdx) => {
      layer.forEach((pt, nIdx) => {
        const label = lIdx === 0 ? `x^r${nIdx}` : lIdx === 1 ? `h${nIdx}` : `y${nIdx}`;
        svg += `<circle cx="${pt.x}" cy="${pt.y}" r="11.5" fill="#161b22" stroke="${strokeColor}" stroke-width="1.5"/>`;
        svg += `<text x="${pt.x}" y="${pt.y + 3}" text-anchor="middle" font-size="8" fill="#e6edf3">${label}</text>`;
      });
    });
    svgEl.innerHTML = svg;
  }
// zk_bitlock_signatures_nn.js — Slice 1B: Forward Pass mod 251 & Blinded Signature Adapter
  async function evaluateAndSign(keyObj, txDigestHex, saltHex, sha256Fn) {
    const xHex = [], rHex = [], xDec = [], rDec = [], inputs = [];
    for (let i = 0; i < 4; i++) {
      const xh = txDigestHex.slice(i * 2, i * 2 + 2);
      const rh = saltHex.slice(i * 2, i * 2 + 2);
      const xd = parseInt(xh, 16);
      const rd = parseInt(rh, 16);
      xHex.push(xh);
      rHex.push(rh);
      xDec.push(xd);
      rDec.push(rd);
      inputs.push((xd ^ rd) % keyObj.mod);
    }

    const hidden = keyObj.B1.map((b, i) => {
      let sum = b;
      for (let j = 0; j < 4; j++) sum += keyObj.W1[i][j] * inputs[j];
      return ((sum % keyObj.mod) + keyObj.mod) % keyObj.mod;
    });

    const output = keyObj.B2.map((b, i) => {
      let sum = b;
      for (let j = 0; j < 4; j++) sum += keyObj.W2[i][j] * hidden[j];
      return ((sum % keyObj.mod) + keyObj.mod) % keyObj.mod;
    });

    const signPreimage = `GPP_SIGN_V1|${output.join(",")}|${saltHex}`;
    const signDigest = await sha256Fn(signPreimage);

    return {
      formula: `input=(x_n^r_n) mod 251 ; y_n=NN(input) mod 251 ; the_sign=SHA256("GPP_SIGN_V1"|y_n|r_n)`,
      actualSummary: `NN_Input = [${inputs.join(", ")}] -> h = [${hidden.join(", ")}] -> y_n = [${output.join(", ")}]`,
      signDigest,
      nnInputs: inputs,
      nnHidden: hidden,
      nnOutput: output
    };
  }

  global.ZkBitLockSigners = global.ZkBitLockSigners || {};
  global.ZkBitLockSigners.NN = {
    id: "NN",
    label: "Modular NN (4 -> 4 -> 3, mod 251)",
    createKeyPair,
    serializeWitness,
    formatPreview,
    renderSvg,
    evaluateAndSign
  };
})(window);
