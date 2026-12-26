<script>
  // 画面は、ホーム（遊びを選ぶ）と、遊びの2つ。スイッチの押しは、選ぶ画面が出ていれば「えらぶ」、
  // 出ていなければ遊びへ渡す。
  import { onMount } from "svelte";
  import * as audio from "./lib/audio.js";
  import { announcement } from "./lib/audio.js";
  import { createSwitchInput } from "./lib/input.js";
  import { scanSelect, scanning } from "./lib/scan.js";
  import Home from "./components/Home.svelte";
  import Baseball from "./components/Baseball.svelte";
  import Boccia from "./components/Boccia.svelte";
  import Settings from "./components/Settings.svelte";

  const GAMES = { baseball: Baseball, boccia: Boccia };

  let screen = $state("home");
  let round = $state(0);
  let settingsOpen = $state(false);
  let pressed = $state(false);
  let playing = $state();
  const Game = $derived(GAMES[screen]);

  let releaseTimer = 0;
  const input = createSwitchInput({
    accepting: () => !settingsOpen,
    onPress(t) {
      audio.unlock();
      pressed = true;
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => (pressed = false), 160);
      if (!scanSelect(t)) playing?.press(t);
    },
    onEscape: () => (settingsOpen = false),
  });

  // 遊んでいるあいだ、画面が消えないようにする（使えない環境では何もしない）。
  let wakeLock = null;
  async function holdScreen() {
    if (screen === "home") {
      wakeLock?.release();
      wakeLock = null;
    } else if (document.visibilityState === "visible" && (!wakeLock || wakeLock.released)) {
      wakeLock = await navigator.wakeLock?.request("screen").catch(() => null);
    }
  }
  $effect(() => {
    screen;
    holdScreen();
  });

  onMount(() => {
    // 支援者がタップしたボタンにフォーカスを残さない（残ると、スイッチの Space がそのボタンを押してしまう）。
    const afterClick = (event) => {
      audio.unlock();
      if (event.detail > 0) event.target.closest?.("button:not([data-switch])")?.blur();
    };
    window.addEventListener("click", afterClick);
    document.addEventListener("visibilitychange", holdScreen);
    return () => {
      input.destroy();
      window.removeEventListener("click", afterClick);
      document.removeEventListener("visibilitychange", holdScreen);
    };
  });
</script>

{#snippet gear()}
  <button class="btn icon" type="button" onclick={() => (settingsOpen = true)} aria-label="設定">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <circle cx="12" cy="12" r="6.6" />
      <path d="M12 2.6v2.4M12 19v2.4M21.4 12H19M5 12H2.6M18.6 5.4l-1.7 1.7M7.1 16.9l-1.7 1.7M18.6 18.6l-1.7-1.7M7.1 7.1 5.4 5.4" />
    </svg>
  </button>
{/snippet}

{#if Game}
  <main class="game">
    <div class="tools">
      <!-- おわりの画面には「おわる」があるので、ここのは隠す。⚙ はホームと同じ右すみに置き、動かさない。 -->
      {#if !$scanning}
        <button class="btn" type="button" onclick={() => (screen = "home")}>おわる</button>
      {/if}
      {@render gear()}
    </div>
    <section class="stage" use:input.surface>
      {#key round}
        <Game bind:this={playing} onAgain={() => (round += 1)} onBack={() => (screen = "home")} />
      {/key}
    </section>
    <button class="press" class:pressed type="button" data-switch use:input.surface>{$scanning ? "えらぶ" : "おす"}</button>
  </main>
{:else}
  <Home {gear} onChoose={(game) => (screen = game)} />
{/if}

{#if settingsOpen}
  <Settings onClose={() => (settingsOpen = false)} />
{/if}

<div class="sr-only" aria-live="polite">{$announcement}</div>

<style>
  .game {
    height: 100vh;
    height: 100dvh;
    display: grid;
    grid-template: "tools" auto "stage" minmax(0, 1fr) "press" clamp(84px, 15vh, 140px) / minmax(0, 1fr);
    gap: 12px;
    padding: 12px 12px 18px;
  }
  .tools {
    grid-area: tools;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .stage {
    grid-area: stage;
    min-height: 0;
    border: var(--border);
    border-radius: 22px;
    overflow: hidden;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  .press {
    grid-area: press;
    border: 5px solid var(--line);
    border-radius: 28px;
    background: var(--turn);
    box-shadow: 0 7px 0 var(--line);
    font-size: clamp(2rem, 7vh, 3.6rem);
    font-weight: 900;
    letter-spacing: 0.12em;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    transition: transform 0.06s ease, box-shadow 0.06s ease;
  }
  .press.pressed,
  .press:active {
    transform: translateY(6px);
    box-shadow: 0 1px 0 var(--line);
  }
  @media (orientation: landscape) and (min-width: 640px) {
    .game {
      grid-template: "stage tools" auto "stage press" minmax(0, 1fr) / minmax(0, 1fr) minmax(180px, 220px);
    }
    .press {
      align-self: end;
      height: clamp(150px, 40vh, 320px);
    }
  }
</style>
