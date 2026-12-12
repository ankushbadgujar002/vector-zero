<div align="center">
  <img src="./public/hero-logo.png" alt="VECTOR ZERO" width="760" />

  <h3>HIGH-VELOCITY 2D MULTIPLAYER TACTICAL JETPACK SHOOTER</h3>

  <p>
    <img src="https://img.shields.io/badge/MULTIPLAYER-WEBSOCKETS-00F0FF?style=for-the-badge&logo=socketdotio&logoColor=white" alt="Multiplayer WebSockets" />
    <img src="https://img.shields.io/badge/REACT-TYPESCRIPT-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="React & TypeScript" />
    <img src="https://img.shields.io/badge/PLATFORM-PC_%26_MOBILE-FF4655?style=for-the-badge" alt="PC and Mobile" />
    <img src="https://img.shields.io/badge/STATUS-LIVE_SERVER-00E676?style=for-the-badge" alt="Live Server" />
  </p>

  <p>
    <strong>Ignite your thrusters, outmaneuver rival squads, and control the airspace.</strong><br />
    Drop into instant 4-letter operation lobbies, battle across six hazardous combat zones, or build your own arena from scratch.
  </p>

  <h4>
    <a href="https://vector-zero.onrender.com">▶ DEPLOY INTO LIVE ARENA (PLAY NOW)</a>
  </h4>
</div>

---

## ⚡ Core Combat Features

* **Authoritative Real-Time Multiplayer:** Low-latency WebSocket physics and hit registration powered by a dedicated Node.js game server (`server.ts`).
* **4-Letter Squad Lobbies:** Spin up a private operation room in one click and share your 4-letter sector code—friends join instantly from PC or mobile with zero account friction.
* **6 Dynamic Combat Sectors:**
  * ⚛️ **Cyber Reactor** — High-voltage industrial core with vertical choke points
  * 🛰️ **Zero-G Orbital** — Low-gravity orbital platform built for aerial dogfights
  * ❄️ **Arctic Outpost** — Sub-zero research station with exposed sightlines
  * 🏜️ **Desert Canyon** — Sun-scorched gorge built for mid-air ambushes
  * 🌿 **Jungle Outpost** — Multi-tiered canopy stronghold for close-quarters flanking
  * 🌋 **Volcanic Foundry** — Molten smelting facility where missteps are lethal
* **Custom Arena & Map Editor:** Design custom layouts, place cover and platforms, and save your tactical maps directly in-browser.
* **Cross-Platform Tactical HUD:** Precision keyboard/mouse aiming on desktop plus adaptive on-screen touch controls and landscape lock on mobile devices.

---

## 🎮 Field Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| **Move & Jetpack Thrust** | `W A S D` / `Arrow Keys` | Left Virtual Stick |
| **Aim & Fire Weapon** | `Mouse` + `Left Click` | Right Aim/Fire Stick |
| **Tactical Scoreboard** | `Tab` | HUD Score Button |

---

## 🛠️ Tech Stack

* **Frontend:** React, TypeScript, Vite, HTML5 Canvas Renderer
* **Backend:** Node.js, `ws` WebSockets, Authoritative Room Simulation (`server/gameRoom.ts`)
* **Deployment:** Render Cloud Web Service (`render.yaml`)

---

## 🚀 Run a Local Server

**Prerequisites:** Node.js (v18+)

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/ankushbadgujar002/vector-zero.git](https://github.com/ankushbadgujar002/vector-zero.git)
   cd vector-zero
