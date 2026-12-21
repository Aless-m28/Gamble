/**
 * Outils de développement uniquement (importé dynamiquement quand import.meta.env.DEV).
 * Toutes les vitesses de simulation (slot, table, online) restent hors du bundle initial.
 */
import type { RoomId } from '../data/rooms';
import type { Game } from '../game/Game';
import { perf } from '../game/perf/perfMonitor';
import { useGameStore } from '../game/store';
import { useWallet } from '../economy/walletStore';
import { useBonusStore } from '../games/bonus/bonusStore';
import { useSessionStore } from '../economy/session';
import { useHoldemStore } from '../games/phase19/holdemStore';
import { useTournamentStore } from '../games/phase19/tournamentStore';
import { useLoyaltyStore } from '../games/phase19/loyaltyStore';
import { useCasinoLifeStore } from '../games/phase19/casinoLifeStore';
import { useCareerStore } from '../games/phase20/careerStore';
import { useLeagueStore } from '../games/phase21/leagueStore';
import { useRankStore } from '../games/phase26/rankStore';
import { useDecorStore } from '../games/phase26/decorStore';
import { useGrandTournoiStore } from '../games/phase26/grandTournoiStore';
import { useProfile } from '../progression/profileStore';
import { useSlotStore } from '../slots/slotStore';
import { useTableStore } from '../games/tableStore';
import { useOnlineStore } from '../net/onlineStore';

export function attachDevBridge(instance: Game): void {
  (window as unknown as Record<string, unknown>).__royale = {
    teleport: (x: number, z: number, yaw: number, pitch?: number) => instance.teleport(x, z, yaw, pitch),
    state: () => instance.getPlayerState(),
    room: () => instance.getRoomId(),
    rooms: () => instance.getRoomIds(),
    roomTo: (id: RoomId) => instance.teleportToRoom(id),
    slot: () => useSlotStore.getState(),
    wallet: () => useWallet.getState(),
    enterMachine: (id: string) => useSlotStore.getState().enterMachine(id),
    spin: () => useSlotStore.getState().spin(),
    leave: () => useSlotStore.getState().leaveMachine(),
    table: () => useTableStore.getState(),
    enterTable: (id: string) => useTableStore.getState().enterTable(id),
    leaveTable: () => useTableStore.getState().leaveTable(),
    slotDebug: () => instance.getSlotDebug(),
    online: () => useOnlineStore.getState(),
    progress: () => useProfile.getState(),
    career: () => useCareerStore.getState(),
    league: () => useLeagueStore.getState(),
    unlockPrestige: () => useCareerStore.setState({ completed: ['ch1-premier-pas', 'ch2-roue-tourne'] }),
    bonus: () => useBonusStore.getState(),
    perf: () => perf.snapshot(),
    perfReset: () => perf.resetRoomStats(),
    openHub: (tab: string) => useGameStore.getState().openPanel(tab as never),
    p12: () => useGameStore.getState().p12,
    openP12: (game: string, tableId?: string) => useGameStore.getState().openP12(game as never, tableId),
    closeP12: () => useGameStore.getState().closeP12(),
    astral: () => useGameStore.getState().astral,
    openAstral: (game: string) => useGameStore.getState().openAstral(game as never),
    closeAstral: () => useGameStore.getState().closeAstral(),
    fortuneWheel: () => useGameStore.getState().fortuneWheel,
    openFortuneWheel: () => useGameStore.getState().openFortuneWheel(),
    closeFortuneWheel: () => useGameStore.getState().closeFortuneWheel(),
    buildTimings: () => instance.getBuildTimings(),
    roomDebug: (id: RoomId) => instance.getRoomDebug(id),
    roomBuildCounts: () => instance.getRoomBuildCounts(),
    visualStats: () => instance.getVisualStats(),
    renderStats: () => instance.getRenderStats(),
    camera: () => instance.getCameraState(),
    holdem: () => useHoldemStore.getState(),
    startHoldem: () => useHoldemStore.getState().start(),
    holdemAct: (action: Parameters<ReturnType<typeof useHoldemStore.getState>['act']>[0]) => useHoldemStore.getState().act(action),
    tournaments: () => useTournamentStore.getState(),
    rank: () => useRankStore.getState(),
    decor: () => useDecorStore.getState(),
    grand: () => useGrandTournoiStore.getState(),
    loyalty: () => useLoyaltyStore.getState(),
    casinoLife: () => useCasinoLifeStore.getState(),
    session: () => useSessionStore.getState(),
    enterRoulette: () => {
      useGameStore.getState().enterGame();
      useTableStore.getState().enterTable('rl-1');
    },
  };
}
