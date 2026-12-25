<script>
  // 支援者の設定。変えるとすぐ効く。開いているあいだは、スイッチの入力を受けない。
  // 名前と選ぶものだけで分かるようにし、説明の文は足さない。支援者が読むので、ふりがなは付けない。
  import { prefs, updatePrefs } from "../lib/prefs.js";
  import { SPIN_RANGE } from "../lib/baseball.js";
  import { SWEEP_RANGE } from "../lib/boccia.js";
  import { SCAN_RANGE } from "../lib/scan.js";
  import { periodAt, positionOf } from "../lib/speed.js";

  let { onClose } = $props();

  const OFF_ON = [[false, "なし"], [true, "あり"]];
  const SECTIONS = [
    ["野球", [
      { key: "spinMs", label: "円盤の速さ", range: SPIN_RANGE, unit: "1周" },
      { key: "atBats", label: "打席の数", options: [[3, "3"], [5, "5"], [10, "10"], [0, "ずっと"]] },
    ]],
    ["ボッチャ", [
      { key: "sweepMs", label: "ランプの速さ", range: SWEEP_RANGE, unit: "1往復" },
      { key: "balls", label: "玉の数", options: [[1, "1"], [3, "3"], [6, "6"]] },
    ]],
    ["音", [
      { key: "volume", label: "音の大きさ", options: [["small", "小さめ"], ["mid", "ふつう"], ["large", "大きめ"]] },
      { key: "cue", label: "タイミングの合図音", options: OFF_ON },
      { key: "speech", label: "結果の読み上げ", options: OFF_ON },
    ]],
    ["光るボタン", [
      { key: "scanMs", label: "光が移る速さ", range: SCAN_RANGE, unit: "1つ" },
      { key: "scanFeedback", label: "光が移ったとき", options: [["none", "なし"], ["tick", "小さな音"], ["speak", "ことばを読む"]] },
    ]],
  ];

  let closeButton;
  $effect(() => closeButton.focus());
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="panel" role="dialog" aria-modal="true" aria-label="設定">
    <header>
      <h2>設定</h2>
      <button class="btn" type="button" bind:this={closeButton} onclick={onClose}>閉じる</button>
    </header>
    <div class="sections">
      {#each SECTIONS as [title, items]}
        <section>
          <h3>{title}</h3>
          {#each items as { key, label, range, unit, options }}
            <div class="item" role="group" aria-label={label}>
              <span class="label">{label}</span>
              {#if range}
                {@const pos = positionOf(range, $prefs[key]) * 100}
                <div class="slider">
                  <span>遅い</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(pos)}
                    style:--pos={`${pos}%`}
                    aria-label={label}
                    aria-valuetext={`${unit} ${($prefs[key] / 1000).toFixed(1)}秒`}
                    oninput={(e) => updatePrefs({ [key]: periodAt(range, e.currentTarget.valueAsNumber / 100) })}
                  />
                  <span>速い</span>
                </div>
              {:else}
                <div class="options">
                  {#each options as [value, text]}
                    <button type="button" aria-pressed={$prefs[key] === value} onclick={() => updatePrefs({ [key]: value })}>{text}</button>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </section>
      {/each}
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    justify-items: center;
    align-items: start;
    padding: max(16px, 4vh) 16px 16px;
    background: rgba(26, 26, 26, 0.45);
  }
  .panel {
    width: min(920px, 100%);
    max-height: calc(96vh - 32px);
    max-height: calc(96dvh - 32px);
    overflow: auto;
    padding: 0 24px 28px;
    border-radius: 16px;
    background: var(--paper);
  }
  header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 0 10px;
    background: var(--paper);
  }
  h2 {
    margin: 0;
    font-size: 1.4rem;
    font-weight: 900;
  }
  .sections {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
    gap: 32px 40px;
  }
  section {
    display: grid;
    align-content: start;
    gap: 20px;
  }
  h3 {
    margin: 0 0 -4px;
    font-size: 1.12rem;
    font-weight: 800;
  }
  .item {
    display: grid;
    gap: 8px;
  }
  .label,
  .slider span {
    font-weight: 600;
    color: var(--ink-soft);
  }
  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .options button {
    min-height: 48px;
    min-width: 5em;
    padding: 6px 14px;
    border: 1px solid var(--edge);
    border-radius: 10px;
    background: var(--paper);
    font-weight: 600;
    cursor: pointer;
  }
  .options button[aria-pressed="true"] {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
    font-weight: 700;
  }
  .slider {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .slider span {
    flex: none;
  }
  input {
    --track: linear-gradient(to right, var(--ink) var(--pos), var(--edge) var(--pos));
    flex: 1;
    min-width: 0;
    height: 48px;
    margin: 0;
    background: none;
    -webkit-appearance: none;
    appearance: none;
    cursor: pointer;
  }
  input::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 4px;
    background: var(--track);
  }
  input::-moz-range-track {
    height: 8px;
    border-radius: 4px;
    background: var(--track);
  }
  input::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 36px;
    height: 36px;
    margin-top: -14px;
    border-radius: 50%;
    background: var(--ink);
    border: 4px solid var(--paper);
    box-shadow: 0 0 0 1px var(--ink);
  }
  input::-moz-range-thumb {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--ink);
    border: 4px solid var(--paper);
    box-shadow: 0 0 0 1px var(--ink);
  }
</style>
