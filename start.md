# FABRIC SIMULATOR

## PROJECT TYPE

Indie Automation Game (Steam Target)

Inspired by workflow diagrams and factory logistics systems.

Machines behave like BPMN nodes.
Conveyors behave like edges.
Items behave like data packets.

Players design automated production graphs.

---

# AGENT TEAM STRUCTURE

The project is developed by a coordinated team of AI agents.

Agents collaborate iteratively and review each other's work.

## Agents

Software Architect  
Game Systems Designer  
UI/UX Designer  
Lead Gameplay Engineer  
Performance Engineer  
QA Automation Engineer

Each agent must stay within their domain expertise.

Agents must review and improve previous outputs before proceeding.

---

# SHARED TEAM GOALS

Fabric Simulator must achieve:

• Deterministic simulation  
• Minimalist UI  
• High performance  
• Scalable architecture

Target performance:

1000+ machines  
5000+ items  
60 FPS rendering

---

# TECH STACK

Engine: Phaser.js  
Language: TypeScript (strict mode)

Architecture style:

Data Oriented Design (DOD)

Simulation Model:

Tick-based deterministic simulation

Simulation Tick Rate: 30 ticks/sec  
Render Rate: 60 FPS

---

# SIMULATION MODEL

Items are lightweight data objects.

Items are NOT physics entities.

Each simulation tick performs:

1. Machine processing
2. Conveyor item movement
3. Output buffer updates

Core structures:

ItemBuffer  
GridCell  
MachineNode  
ConnectionEdge

---

# CORE SYSTEMS

GridSystem  
ItemFlowSystem  
MachineRegistry  
ConveyorSystem  
RenderingSystem  
CameraSystem  
BlueprintSystem  
SaveLoadSystem  
ModdingSystem

---

# MACHINE TYPES

SourceNode  
Conveyor  
Splitter  
Cutter  
Rotator  
Mixer  
LogicGateway  
ProgrammableNode

Logic machines support simple rules:

if item.color == RED
route output_A
else
route output_B

---

# GAME MODES

Campaign Mode  
40+ levels with progressive mechanics.

Time Challenge Mode  
Players complete goals within time limits.

Chill Sandbox Mode  
Unlimited building and experimentation.

Challenge Mode  
Random constraints and puzzles.

---

# MODDING SUPPORT

Machines are data-driven.

Machine definitions are loaded from JSON.

Location:

data/machines/

Example schema:

{
"id": "splitter",
"displayName": "Splitter",
"inputs": 1,
"outputs": 2,
"processingTime": 0.1
}

Machines register through:

MachineRegistry.register(machineDefinition)

---

# PROJECT STRUCTURE

src/
core/
simulation/
grid/
items/
machines/
flow/

rendering/
scenes/
camera/

ui/
editor/
panels/

systems/
save/
blueprint/
modding/

data/
machines/
levels/

---

# DEVELOPMENT PHASES

## Phase 1

Core simulation architecture.

## Phase 2

Grid system and item flow engine.

## Phase 3

Conveyor system with backpressure logic.

## Phase 4

Machine processing systems.

## Phase 5

UI editor and machine placement.

## Phase 6

Game modes and progression.

## Phase 7

Performance optimization.

---

# AGENT WORKFLOW

Agents operate in the following sequence:

1️⃣ Software Architect defines architecture.

2️⃣ Game Systems Designer defines gameplay systems.

3️⃣ Lead Gameplay Engineer implements simulation logic.

4️⃣ UI/UX Designer defines editor and machine visuals.

5️⃣ Performance Engineer reviews algorithms and data structures.

6️⃣ QA Engineer creates stress tests and validation scenarios.

Each step must be reviewed before proceeding.

---

# OUTPUT REQUIREMENTS

Agents must produce:

• Architecture diagrams  
• TypeScript interfaces  
• System descriptions  
• Folder structure  
• Implementation plan

Code should NOT be written until architecture is approved.

---

# START COMMAND

Agent Team: Begin Phase 1.

Software Architect:

Define the global simulation state and grid system.

Game Systems Designer:

Define the base machine behaviors and item transformation logic.

UI/UX Designer:

Define BPMN-style machine nodes and connection visuals.

Important:

Focus on architecture and system design first.

Do NOT implement full code yet.
