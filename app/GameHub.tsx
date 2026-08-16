"use client";

import { useState } from "react";
import { SnowGame } from "./game/SnowGame";
import { RaceLobby } from "./race/RaceLobby";

type GameMode = "menu" | "endless" | "race";

export function GameHub() {
  const [mode, setMode] = useState<GameMode>("menu");

  if (mode === "endless") {
    return <SnowGame onExit={() => setMode("menu")} />;
  }
  if (mode === "race") {
    return <RaceLobby onExit={() => setMode("menu")} />;
  }

  return (
    <main className="mode-shell">
      <section className="mode-hero">
        <p className="eyebrow">Choose your line</p>
        <h1>雪线<span>SNOWLINE</span></h1>
        <p>一个人追逐极限，或邀请朋友在同一条雪道上一决高下。</p>
      </section>
      <section className="mode-grid" aria-label="选择游戏模式">
        <button className="mode-card mode-card-endless" type="button" onClick={() => setMode("endless")}>
          <span className="mode-number">01</span>
          <span className="micro-label">Solo</span>
          <strong>标准无尽模式</strong>
          <small>保留原版玩法 · 刷新本地最远纪录</small>
          <span className="mode-action">开始滑行 →</span>
        </button>
        <button className="mode-card mode-card-race" type="button" onClick={() => setMode("race")}>
          <span className="mode-number">02</span>
          <span className="micro-label">Online · 2 players</span>
          <strong>双人竞速模式</strong>
          <small>创建房间 · 自定终点 · 实时对决</small>
          <span className="mode-action">邀请朋友 →</span>
        </button>
      </section>
    </main>
  );
}
