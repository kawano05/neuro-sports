<script>
  // 部屋にいる人。番の人は黄色く光る。押した人は、行のまわりに黄色い輪が出る（だれが押したかが分かる）。
  // 野球では、名前の横に打席の数だけ丸を並べ、打つたびに埋める（あと何回打てるかが見える）。
  // 打った丸は黒、ホームランは円盤の真ん中と同じオレンジ。番の人の行（黄色）の上でも見分けられる。
  import { onMount } from "svelte";
  import { session } from "../lib/app.js";
  import { MAX_PLAYING, playingCount } from "../lib/engine.js";
  import { rb, TEAM_LABELS } from "../lib/text.js";
  import PlayerMark from "./PlayerMark.svelte";

  /** compact … 遊んでいるあいだの細い列。full … 待っている部屋の大きい列（ホストの操作つき）。 */
  let { compact = false, showTeams = false } = $props();

  const state = $derived($session.state);
  const myId = $derived($session.myId);
  const isHost = $derived($session.mode === "host" || $session.mode === "solo");
  // あそぶ人が8人いると、見るだけの人は あそぶ に変えられない。
  const playFull = $derived(playingCount(state) >= MAX_PLAYING);

  // 野球の打席の丸。
  // 打席の丸は、打席制と「みんなで」のとき（イニング制は、回とアウトで進む）。
  const bb = $derived(state.game === "baseball" && state.screen === "game" && state.baseball && state.baseball.mode !== "innings" ? state.baseball : null);
  const atBatLimit = $derived(Number(state.settings.baseball.atBats) || 0);
  function slots(id) {
    const hits = (bb?.log || []).filter((l) => l.playerId === id).map((l) => l.n);
    if (atBatLimit > 0) return Array.from({ length: atBatLimit }, (_, i) => hits[i] ?? 0);
    return hits;
  }

  // 押した人を、少しのあいだ光らせる。
  let pulses = $state({});
  onMount(() =>
    session.onEvents((events) => {
      for (const e of events) {
        if (!e.playerId) continue;
        if (e.kind !== "test" && e.kind !== "cheer" && e.kind !== "swing" && e.kind !== "lock") continue;
        const key = `${e.playerId}`;
        pulses = { ...pulses, [key]: { id: e.id, kind: e.kind } };
        setTimeout(() => {
          if (pulses[key]?.id === e.id) {
            const { [key]: _, ...rest } = pulses;
            pulses = rest;
          }
        }, 900);
      }
    })
  );

  // 外すのは2回押し（1回目で「はずす？」、もう1回で外す）。まちがえて外さないように。
  let confirmRemove = $state(null);
  function removeClick(player) {
    if (confirmRemove === player.id) {
      confirmRemove = null;
      session.removePlayer(player.id);
      return;
    }
    confirmRemove = player.id;
    setTimeout(() => {
      if (confirmRemove === player.id) confirmRemove = null;
    }, 3000);
  }

  function makeTurn(player) {
    if (!isHost || state.screen !== "game" || !player.connected) return;
    session.act({ type: "setTurn", id: player.id });
  }
</script>

<ul class="players" class:compact>
  {#each state.players.filter((p) => !p.removed) as player (player.id)}
    {@const turn = state.turn?.playerId === player.id}
    {@const pulse = pulses[player.id]}
    <li
      class="player"
      class:turn
      class:away={!player.connected}
      class:watch={player.role === "watch"}
      class:pulse={!!pulse}
      class:cheer={pulse?.kind === "cheer"}
      style="--pc: {player.color}"
    >
      <button
        class="who"
        type="button"
        disabled={!isHost || state.screen !== "game" || !player.connected}
        onclick={() => makeTurn(player)}
        aria-label={`${player.name}${turn ? "（ばん）" : ""}`}
      >
        <PlayerMark color={player.color} team={showTeams && player.role === "play" ? player.team : null} size={compact ? 32 : 40} />
        <span class="name">{player.name}{#if player.id === myId}<span class="you">{@html rb("（じぶん）")}</span>{/if}</span>
      </button>

      {#if bb && player.role === "play"}
        <span class="slots" aria-label={`${slots(player.id).filter(Boolean).length}かい うった`}>
          {#each slots(player.id) as n}
            <span class="slot" class:hit={n > 0} class:hr={n === 4}></span>
          {/each}
        </span>
      {/if}

      {#if !compact}
        <div class="controls">
          {#if isHost && player.id !== myId}
            <button
              class="btn small remove"
              class:confirm={confirmRemove === player.id}
              type="button"
              aria-label={`${player.name}を へやから はずす`}
              onclick={() => removeClick(player)}
            >
              {@html rb(confirmRemove === player.id ? "はずす？" : "×")}
            </button>
          {/if}
          {#if isHost || player.id === myId}
            <button
              class="btn small"
              type="button"
              disabled={player.role === "watch" && playFull}
              onclick={() =>
                player.id === myId
                  ? session.setMyRole(player.role === "play" ? "watch" : "play")
                  : session.act({ type: "setRole", id: player.id, role: player.role === "play" ? "watch" : "play" })}
            >
              {@html rb(player.role === "play" ? "あそぶ" : playFull ? "見[み]るだけ（いっぱい）" : "見[み]るだけ")}
            </button>
          {:else}
            <span class="role">{@html rb(player.role === "play" ? "あそぶ" : "見[み]るだけ")}</span>
          {/if}
          {#if showTeams && player.role === "play"}
            {#if isHost}
              <button
                class="btn small team {player.team}"
                type="button"
                onclick={() => session.act({ type: "setTeam", id: player.id, team: player.team === "red" ? "blue" : "red" })}
              >
                {TEAM_LABELS[player.team]}
              </button>
            {:else}
              <span class="role team {player.team}">{TEAM_LABELS[player.team]}</span>
            {/if}
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .players {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .players.compact {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .player {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px;
    background: var(--paper);
    border: 2px solid var(--rule);
    border-radius: var(--radius);
  }
  .compact .player {
    padding: 4px 10px 4px 6px;
  }
  /* 番の人の行は、黄色いふちと左の帯。中は白のまま（打席の丸が黄色に埋もれない）。 */
  .player.turn {
    border-color: var(--turn);
    box-shadow: inset 8px 0 0 var(--turn), 0 0 0 2px var(--turn);
  }
  .player.away {
    opacity: 0.4;
  }
  /* 押した人の行は、まわりに黄色い輪が出る。大きさは変えない（前は 1.12 倍にしていて、
     幅いっぱいの行が画面からはみ出し、押すたびに横のスクロールバーが出ていた）。 */
  .player.pulse {
    animation: bump 0.45s ease;
  }
  .player.turn.pulse {
    animation-name: bump-turn;
  }
  .player.pulse:not(.turn) {
    background: #fff9c9;
  }
  @keyframes bump {
    0%,
    100% {
      box-shadow: 0 0 0 0 rgba(255, 196, 0, 0);
    }
    35% {
      box-shadow: 0 0 0 7px rgba(255, 196, 0, 0.8);
    }
  }
  @keyframes bump-turn {
    0%,
    100% {
      box-shadow: inset 8px 0 0 var(--turn), 0 0 0 2px var(--turn);
    }
    35% {
      box-shadow: inset 8px 0 0 var(--turn), 0 0 0 9px var(--turn);
    }
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    min-width: 0;
    font-weight: 800;
  }
  .who:disabled {
    cursor: default;
    opacity: 1;
  }
  .name {
    font-size: 1.2rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .compact .name {
    font-size: 1rem;
  }
  .you {
    font-size: 0.8em;
    color: var(--ink-soft);
    margin-left: 4px;
  }
  .controls {
    display: flex;
    gap: 8px;
    flex: none;
  }
  .role {
    font-weight: 800;
    padding: 6px 10px;
    border-radius: 8px;
    color: var(--ink-soft);
  }
  .team.red {
    background: var(--red);
    border-color: var(--red);
    color: #fff;
  }
  .team.blue {
    background: var(--blue);
    border-color: var(--blue);
    color: #fff;
  }
  .remove {
    min-width: 44px;
    color: var(--ink-soft);
  }
  .remove.confirm {
    background: var(--danger);
    border-color: var(--danger);
    color: #fff;
  }
  .slots {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-left: auto;
  }
  .slot {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2.5px solid var(--line);
    background: #ffffff;
  }
  .slot.hit {
    background: var(--line);
  }
  .slot.hr {
    background: var(--homerun);
  }
</style>
