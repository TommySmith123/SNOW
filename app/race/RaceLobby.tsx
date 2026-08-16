"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SnowGame } from "../game/SnowGame";
import { DEFAULT_TARGET_DISTANCE, normalizeTargetDistance } from "./rules";
import type {
  RaceCredentials,
  RaceLocalSnapshot,
  RaceRoomSnapshot,
} from "./types";

interface RaceLobbyProps {
  onExit(): void;
}

interface RaceResponse {
  room?: RaceRoomSnapshot;
  credentials?: RaceCredentials;
  error?: string;
}

async function raceRequest(payload: Record<string, unknown>): Promise<RaceResponse> {
  const response = await fetch("/api/race", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as RaceResponse;
  if (!response.ok) throw new Error(data.error || "联机服务暂时不可用");
  return data;
}

export function RaceLobby({ onExit }: RaceLobbyProps) {
  const [panel, setPanel] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [targetDistance, setTargetDistance] = useState(DEFAULT_TARGET_DISTANCE);
  const [credentials, setCredentials] = useState<RaceCredentials | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved = sessionStorage.getItem("snowline-race-room");
      if (!saved) return null;
      const parsed = JSON.parse(saved) as RaceCredentials;
      return parsed.code && parsed.token && (parsed.slot === 1 || parsed.slot === 2)
        ? parsed
        : null;
    } catch {
      return null;
    }
  });
  const [room, setRoom] = useState<RaceRoomSnapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const updateBusyRef = useRef(false);

  const leaveLocalRoom = useCallback(() => {
    sessionStorage.removeItem("snowline-race-room");
    setCredentials(null);
    setRoom(null);
  }, []);

  const applyResponse = useCallback((response: RaceResponse) => {
    if (response.credentials) {
      setCredentials(response.credentials);
      sessionStorage.setItem("snowline-race-room", JSON.stringify(response.credentials));
    }
    if (response.room) setRoom(response.room);
    setError("");
  }, []);

  useEffect(() => {
    if (!credentials || room) return;
    void raceRequest({ action: "poll", code: credentials.code, token: credentials.token })
      .then(applyResponse)
      .catch(() => leaveLocalRoom());
  }, [applyResponse, credentials, leaveLocalRoom, room]);

  const submit = useCallback(async (action: "create" | "join") => {
    setBusy(true);
    setError("");
    try {
      const response = await raceRequest(
        action === "create"
          ? { action, name, targetDistance: normalizeTargetDistance(targetDistance) }
          : { action, name, code: joinCode },
      );
      applyResponse(response);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "无法进入房间");
    } finally {
      setBusy(false);
    }
  }, [applyResponse, joinCode, name, targetDistance]);

  useEffect(() => {
    if (!credentials || !room || room.status === "finished") return;
    const poll = window.setInterval(() => {
      void raceRequest({ action: "poll", code: credentials.code, token: credentials.token })
        .then(applyResponse)
        .catch(() => undefined);
    }, room.status === "waiting" ? 700 : 220);
    return () => window.clearInterval(poll);
  }, [applyResponse, credentials, room]);

  const setReady = useCallback(async (ready: boolean) => {
    if (!credentials) return;
    setBusy(true);
    try {
      applyResponse(await raceRequest({
        action: "ready",
        code: credentials.code,
        token: credentials.token,
        ready,
      }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "无法更新准备状态");
    } finally {
      setBusy(false);
    }
  }, [applyResponse, credentials]);

  const updateTarget = useCallback(async (distance: number) => {
    if (!credentials) return;
    const normalized = normalizeTargetDistance(distance);
    setTargetDistance(normalized);
    setBusy(true);
    try {
      applyResponse(await raceRequest({
        action: "target",
        code: credentials.code,
        token: credentials.token,
        targetDistance: normalized,
      }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "无法修改终点");
    } finally {
      setBusy(false);
    }
  }, [applyResponse, credentials]);

  const sendSnapshot = useCallback((snapshot: RaceLocalSnapshot) => {
    if (!credentials || !room || room.status !== "running" || updateBusyRef.current) return;
    updateBusyRef.current = true;
    void raceRequest({
      action: "update",
      code: credentials.code,
      token: credentials.token,
      state: snapshot,
    })
      .then(applyResponse)
      .catch(() => undefined)
      .finally(() => { updateBusyRef.current = false; });
  }, [applyResponse, credentials, room]);

  if (credentials && room && room.status !== "waiting") {
    return (
      <SnowGame
        race={{ room, slot: credentials.slot, onSnapshot: sendSnapshot, onExit: leaveLocalRoom }}
      />
    );
  }

  if (credentials && room) {
    const me = room.players.find((player) => player.slot === credentials.slot);
    const settingsLocked = room.players.some((player) => player.ready);
    return (
      <main className="lobby-shell">
        <section className="lobby-card room-card">
          <div className="lobby-heading">
            <div>
              <p className="eyebrow">Private race room</p>
              <h1>房间 <button className="room-code" type="button" onClick={() => void navigator.clipboard.writeText(room.code)}>{room.code}</button></h1>
              <p>点击房间码即可复制，然后发给朋友。</p>
            </div>
            <button className="text-button" type="button" onClick={leaveLocalRoom}>退出房间</button>
          </div>

          <div className="room-setting">
            <span>本局终点</span>
            <strong>{room.targetDistance.toLocaleString()} m</strong>
            {credentials.slot === 1 && !settingsLocked && (
              <div className="distance-pills" aria-label="设置终点距离">
                {[1000, 3000, 5000, 10000].map((distance) => (
                  <button key={distance} type="button" className={room.targetDistance === distance ? "is-active" : ""} onClick={() => void updateTarget(distance)}>
                    {distance / 1000} km
                  </button>
                ))}
              </div>
            )}
            {settingsLocked && <small>有人准备后，终点设置已锁定</small>}
          </div>

          <div className="player-slots">
            {[1, 2].map((slot) => {
              const player = room.players.find((item) => item.slot === slot);
              return (
                <div key={slot} className={`player-slot ${player?.ready ? "is-ready" : ""}`}>
                  <span>P{slot}</span>
                  <strong>{player?.name ?? "等待朋友加入…"}</strong>
                  <small>{player ? (player.ready ? "已准备" : "未准备") : "空位"}</small>
                </div>
              );
            })}
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" type="button" disabled={busy || room.players.length < 2} onClick={() => void setReady(!me?.ready)}>
            {room.players.length < 2 ? "等待朋友加入" : me?.ready ? "取消准备" : "确认准备"}
          </button>
          <p className="lobby-note">双方都确认准备后，系统自动进行 3、2、1 倒计时。</p>
        </section>
      </main>
    );
  }

  return (
    <main className="lobby-shell">
      <section className="lobby-card">
        <button className="back-link" type="button" onClick={onExit}>← 返回模式选择</button>
        <p className="eyebrow">Online head-to-head</p>
        <h1>双人竞速</h1>
        <p className="lobby-intro">两人同图出发。摔倒后仍可观战；都摔倒比距离，抵达终点比速度。</p>

        <div className="lobby-tabs" role="tablist" aria-label="房间操作">
          <button type="button" className={panel === "create" ? "is-active" : ""} onClick={() => setPanel("create")}>创建房间</button>
          <button type="button" className={panel === "join" ? "is-active" : ""} onClick={() => setPanel("join")}>加入房间</button>
        </div>

        <label className="field-label">
          你的称呼
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={12} placeholder="例如：雪狐" />
        </label>

        {panel === "create" ? (
          <>
            <div className="field-label">
              终点距离 <small>默认 3000 米</small>
              <div className="distance-pills">
                {[1000, 3000, 5000, 10000].map((distance) => (
                  <button key={distance} type="button" className={targetDistance === distance ? "is-active" : ""} onClick={() => setTargetDistance(distance)}>
                    {distance / 1000} km
                  </button>
                ))}
              </div>
              <input type="number" min={500} max={20000} step={100} value={targetDistance} onChange={(event) => setTargetDistance(Number(event.target.value))} aria-label="自定义终点距离（米）" />
            </div>
            <button className="primary-button" type="button" disabled={busy} onClick={() => void submit("create")}>
              {busy ? "正在创建…" : "创建房间"}
            </button>
          </>
        ) : (
          <>
            <label className="field-label">
              六位房间码
              <input className="code-input" value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} maxLength={6} placeholder="ABC123" />
            </label>
            <button className="primary-button" type="button" disabled={busy || joinCode.length !== 6} onClick={() => void submit("join")}>
              {busy ? "正在加入…" : "加入房间"}
            </button>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </main>
  );
}
