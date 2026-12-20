<script>
  // 支援者の設定。遊びの決まり（速さ・当たる広さなど）はホストだけが変えられ、
  // 全員に同じに効く（試合の途中でも、すぐ効く）。音と光るボタンは、この端末だけ。
  // 開いているあいだは、スイッチの入力を受けない（キーボードで普通に操作するため）。
  //
  // 書き方（2026-12-20 に作り直した）:
  // - 支援者が読む画面なので、ふりがなを付けない普通の書き方にする（試合の画面は今のまま）。
  // - 名前と選ぶものだけで分かるようにする。説明の文や「はじめ」の印は足さない（見れば分かることを重ねない）。
  //   「部屋の全員に効きます」の一行も外した（持ち主の判断）。
  // - 速さ（円盤・ランプ・光が移る）は、遅い ⇔ 速い のスライダー（lib/speed.js。値は1周の ms）。
  //   動かしている最中は送らず、指を離したときに決める（ホストが全員へ配るのを、ドラッグ中に続けないため）。
  //   選ぶものの（ ）は、言葉だけでは分からないときだけ（みんなで＝アウトなし、押す回数で何が決まるか）。
  // - 並びは、遅い → 速い、なし → ありにそろえる。
  // - タブを切りかえてもタブが動かないように、パネルは上にそろえる（中央だと高さでずれていた）。
  import { untrack } from "svelte";
  import { session, prefs, updatePrefs } from "../lib/app.js";
  import { speedPeriod } from "../lib/engine.js";
  import { SPIN_RANGE_MS } from "../lib/games/baseball.js";
  import { SWEEP_RANGE_MS } from "../lib/games/boccia.js";
  import { SCAN_RANGE_MS, DEFAULT_SCAN_MS } from "../lib/scan.js";
  import { clampPeriod, periodAt, positionOf } from "../lib/speed.js";

  let { onClose } = $props();

  const state = $derived($session.state);
  const isHost = $derived($session.mode === "host" || $session.mode === "solo");
  // タブ: 野球・ボッチャ・この端末（ホスト）。ゲストは この端末 だけ。
  // 以前は、いま部屋で選んでいる遊びの設定しか出ず、ボッチャの設定が見つからなかった。
  const TABS = [
    ["baseball", "野球"],
    ["boccia", "ボッチャ"],
    ["device", "この端末"],
  ];
  let tab = $state(
    untrack(() => ($session.mode === "host" || $session.mode === "solo" ? $session.state?.game || "baseball" : "device"))
  );

  const seconds = (ms) => (ms / 1000).toFixed(1);

  const OFF_ON = [
    [false, "なし"],
    [true, "あり"],
  ];

  /** 遊びの決まり（state.settings[game][key]）。sub は、上の項目しだいで出る項目（字下げする）。 */
  const GAME_SECTIONS = {
    baseball: [
      {
        title: "むずかしさ",
        items: [
          { key: "speed", label: "円盤の速さ", range: SPIN_RANGE_MS, text: (ms) => `1周 ${seconds(ms)}秒` },
          { key: "width", label: "当たる広さ", options: [["narrow", "せまい"], ["normal", "ふつう"], ["wide", "ひろい"], ["always", "いつでも"]] },
          { key: "cue", label: "タイミングの合図音", options: OFF_ON },
        ],
      },
      {
        title: "試合の進め方",
        items: [
          { key: "format", label: "試合の形", options: [["atbats", "打席制"], ["innings", "イニング制"], ["together", "みんなで（アウトなし）"]] },
          { key: "innings", label: "何回まで", sub: true, options: [[1, "1回"], [2, "2回"], [3, "3回"]], when: (set) => set.format === "innings" },
          { key: "atBats", label: "1人の打席数", sub: true, options: [[1, "1"], [2, "2"], [3, "3"], [5, "5"], [0, "ずっと"]], when: (set) => set.format !== "innings" },
          { key: "rotate", label: "打つ人の交代", options: [["auto", "打ったら次の人"], ["manual", "支援者が決める"]] },
        ],
      },
    ],
    boccia: [
      {
        title: "むずかしさ",
        items: [
          { key: "speed", label: "ランプの速さ", range: SWEEP_RANGE_MS, text: (ms) => `1往復 ${seconds(ms)}秒` },
          { key: "presses", label: "押す回数", options: [[1, "1回（向き）"], [2, "2回（向きと強さ）"]] },
          { key: "guide", label: "届く所の線", options: OFF_ON },
          { key: "cue", label: "タイミングの合図音", options: OFF_ON },
        ],
      },
      {
        title: "試合の進め方",
        items: [{ key: "balls", label: "1チームの玉", options: [[1, "1"], [2, "2"], [3, "3"], [6, "6"]] }],
      },
    ],
  };

  /** この端末の好み（prefs[key]）。 */
  const DEVICE_SECTIONS = [
    {
      title: "音",
      items: [
        { key: "volume", label: "音の大きさ", options: [["small", "小さめ"], ["mid", "ふつう"], ["large", "大きめ"]] },
        { key: "speech", label: "試合の読み上げ", options: OFF_ON },
      ],
    },
    {
      title: "光るボタン",
      items: [
        { key: "scanFeedback", label: "光が移ったとき", options: [["none", "なし"], ["tick", "小さな音"], ["speak", "ことばを読む"]] },
        { key: "scanMs", label: "光が移る速さ", range: SCAN_RANGE_MS, text: (ms) => `${seconds(ms)}秒ごと` },
      ],
    },
  ];

  const gameValue = (game, key) => (key === "speed" ? speedPeriod(game, state.settings[game].speed) : state.settings[game][key]);
  const deviceValue = (key) => (key === "scanMs" ? clampPeriod(SCAN_RANGE_MS, $prefs.scanMs) ?? DEFAULT_SCAN_MS : $prefs[key]);

  /** スライダーの見た目（つまみの位置と、左の濃い所）を ms に合わせる。 */
  function showSpeed(input, range, ms) {
    const pos = positionOf(range, ms) * 100;
    input.value = String(Math.round(pos));
    input.style.setProperty("--pos", `${pos}%`);
  }

  let dialog;
  $effect(() => {
    dialog?.querySelector("button")?.focus();
  });
</script>

<!-- 速さのスライダー。左が遅い、右が速い。 -->
{#snippet slider(item, ms, choose)}
  {@const id = `speed-${item.key}-${item.range.slow}`}
  {@const pos = positionOf(item.range, ms) * 100}
  <div class="item">
    <label class="label" for={id}>{item.label}</label>
    <div class="slider">
      <span class="end" aria-hidden="true">遅い</span>
      <input
        {id}
        type="range"
        min="0"
        max="100"
        step="1"
        value={Math.round(pos)}
        style={`--pos: ${pos}%`}
        aria-valuetext={item.text(ms)}
        oninput={(e) => {
          // 動かしている最中も、見た目と読み上げの値は追いかける（決めるのは指を離したとき）。
          const el = e.currentTarget;
          el.style.setProperty("--pos", `${el.value}%`);
          el.setAttribute("aria-valuetext", item.text(periodAt(item.range, el.valueAsNumber / 100)));
        }}
        onchange={(e) => {
          const next = periodAt(item.range, e.currentTarget.valueAsNumber / 100);
          choose(next);
          showSpeed(e.currentTarget, item.range, next);
        }}
      />
      <span class="end" aria-hidden="true">速い</span>
    </div>
  </div>
{/snippet}

{#snippet choices(item, current, choose)}
  <div class="item" class:sub={item.sub} role="group" aria-label={item.label}>
    <p class="label">{item.label}</p>
    <div class="seg">
      {#each item.options as [value, text]}
        <button type="button" class="opt" class:on={current === value} aria-pressed={current === value} onclick={() => choose(value)}>
          {text}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="panel" role="dialog" aria-modal="true" aria-label="設定" bind:this={dialog}>
    <div class="top">
      <header>
        <h2>設定</h2>
        <button class="btn small" type="button" onclick={onClose}>閉じる</button>
      </header>

      {#if isHost && state}
        <div class="tabs" role="tablist">
          {#each TABS as [id, label]}
            <button type="button" role="tab" class="tab" class:on={tab === id} aria-selected={tab === id} onclick={() => (tab = id)}>
              {label}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if isHost && state && tab !== "device"}
      {@const game = tab}
      {#each GAME_SECTIONS[game] as section}
        <section>
          <h3>{section.title}</h3>
          {#each section.items.filter((item) => !item.when || item.when(state.settings[game])) as item (item.key)}
            {@const choose = (value) => session.act({ type: "settings", game, key: item.key, value })}
            {#if item.range}
              {@render slider(item, gameValue(game, item.key), choose)}
            {:else}
              {@render choices(item, gameValue(game, item.key), choose)}
            {/if}
          {/each}
        </section>
      {/each}
    {:else}
      {#each DEVICE_SECTIONS as section}
        <section>
          <h3>{section.title}</h3>
          {#each section.items as item (item.key)}
            {@const choose = (value) => updatePrefs({ [item.key]: value })}
            {#if item.range}
              {@render slider(item, deviceValue(item.key), choose)}
            {:else}
              {@render choices(item, deviceValue(item.key), choose)}
            {/if}
          {/each}
        </section>
      {/each}
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(26, 26, 26, 0.45);
    display: grid;
    justify-items: center;
    align-items: start;
    padding: max(16px, 4vh) 16px 16px;
    z-index: 50;
  }
  .panel {
    width: min(640px, 100%);
    max-height: calc(100vh - 32px - 4vh);
    max-height: calc(100dvh - 32px - 4vh);
    overflow: auto;
    background: var(--paper);
    border-radius: 16px;
    padding: 16px 20px 22px;
    display: grid;
    gap: 12px;
    align-content: start;
  }
  /* 中がスクロールしても（iPad の横向きなど）、「閉じる」とタブが見えたままになるように上に残す。
     top をパネルの上の余白ぶん負にして、余白のすき間から下の文字がのぞかないようにする。 */
  .top {
    position: sticky;
    top: -16px;
    z-index: 2;
    margin: -16px -20px 0;
    padding: 16px 20px 4px;
    background: var(--paper);
    display: grid;
    gap: 12px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 1.4rem;
    font-weight: 900;
  }
  /* 閉じるも、選ぶボタンと同じ 48px の高さにして押しやすく。 */
  header .btn {
    min-height: 48px;
    padding-inline: 16px;
  }
  /* 線は「いま選んでいるタブ」の下線だけ。まとまりは線ではなく、見出しと余白で見せる。 */
  .tabs {
    display: flex;
    gap: 4px;
  }
  .tab {
    min-height: 48px;
    padding: 4px 16px 2px;
    background: none;
    border: 0;
    border-bottom: 3px solid transparent;
    font-weight: 800;
    font-size: 1.1rem;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .tab.on {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }
  .tab:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: -3px;
  }
  /* 余白は 8（項目名と選ぶもの）・20（項目どうし）・28（まとまりどうし）。 */
  section {
    display: grid;
  }
  section + section {
    margin-top: 16px;
  }
  h3 {
    margin: 0 0 12px;
    font-size: 1.12rem;
    font-weight: 800;
    color: var(--ink);
  }
  .item {
    display: grid;
    gap: 8px;
  }
  .item + .item {
    margin-top: 20px;
  }
  /* 上の項目しだいで出る項目（「試合の形」の下の「1人の打席数」など）は、近づけて少し字下げ。 */
  .item.sub {
    margin-top: 12px;
    margin-left: 16px;
  }
  .label {
    margin: 0;
    font-weight: 600;
    font-size: 1rem;
    color: var(--ink-soft);
  }
  .seg {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .opt {
    min-height: 48px;
    min-width: 5.5em;
    padding: 6px 14px;
    /* 白地とのコントラストが 3:1 になる、いちばん薄い色（--rule-strong だと 2.2:1 で、押せる所が見えにくい）。 */
    border: 1px solid #9a8b6c;
    border-radius: 10px;
    background: var(--paper);
    font-weight: 600;
    font-size: 1rem;
    cursor: pointer;
  }
  /* 速さのスライダー。つまみは選ぶボタンと同じ濃い色、左の濃い所が「いまの速さ」。
     右の所は、選ぶボタンの枠と同じ色（白地とのコントラスト 3:1）。 */
  .slider {
    display: flex;
    align-items: center;
    gap: 14px;
    max-width: 520px;
  }
  .end {
    flex: none;
    font-weight: 600;
    color: var(--ink-soft);
  }
  input[type="range"] {
    flex: 1;
    min-width: 0;
    height: 48px;
    margin: 0;
    background: transparent;
    -webkit-appearance: none;
    appearance: none;
    cursor: pointer;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--ink) var(--pos), #9a8b6c var(--pos));
  }
  input[type="range"]::-moz-range-track {
    height: 8px;
    border-radius: 4px;
    background: linear-gradient(to right, var(--ink) var(--pos), #9a8b6c var(--pos));
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 36px;
    height: 36px;
    margin-top: -14px;
    border-radius: 50%;
    background: var(--ink);
    border: 4px solid var(--paper);
    box-shadow: 0 0 0 1px var(--ink);
  }
  input[type="range"]::-moz-range-thumb {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--ink);
    border: 4px solid var(--paper);
    box-shadow: 0 0 0 1px var(--ink);
  }
  input[type="range"]:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: 2px;
    border-radius: 8px;
  }
  .opt.on {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
    font-weight: 700;
  }
</style>
