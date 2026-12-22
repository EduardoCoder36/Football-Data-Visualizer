import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  ComposedChart,
  LineChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { TeamOption } from "./TeamSelectorBar";
import GenericTeamCrest, { resolveCanonicalTla } from "./GenericTeamCrest";
import { getAccessibleTeamColor } from "../../constants/teamColors";
import { MetricType } from "../../types/trajectory";
import { MetricToggle } from "../charts/MetricToggle";
import { TeamMetricChips, getAccessibleChipColor } from "../charts/TeamMetricChips";
import { useTheme } from "../theme/ThemeProvider";
import {
  fetchTeamMetrics,
  TeamMetricPoint,
  TeamMetricKey,
  MetricChipConfig,
  TEAM_METRIC_CHIPS,
  DEFAULT_ACTIVE_METRICS,
} from "../../services/teamMetricsService";
import { supabase } from "../../lib/supabaseClient";

export interface TrajectoryDataRow {
  team_id: number;
  games_played: number;
  is_completed: boolean;
  cumulative_points: number;
  cumulative_goals_for: number;
  cumulative_goals_against: number;
  baseline_points: number | null;
  baseline_goals_for: number | null;
  baseline_goals_against: number | null;
  same_opponent_points: number | null;
  same_opponent_goals_for: number | null;
  same_opponent_goals_against: number | null;
}

export type ViewMode = "comparison" | "team_metrics";
export type ComparisonLayout = "side_by_side" | "combined";
export type AxisSide = "left" | "right";
export type TrajectoryZoomMode = "rolling_8" | "season_to_date" | "full_season";

export interface TrajectoryChartProps {
  teams: TeamOption[];
  selectedTeamIds: number[];
  trajectories: TrajectoryDataRow[];
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  onSelectSingleTeam?: (teamId: number) => void;
  onToggleTeam?: (teamId: number) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

interface PointCoord {
  x: number;
  y: number;
  index: number;
}

interface AxisConfig {
  domain: [number, number];
  ticks: number[];
}

/**
 * Computes a clean, shared numeric Y-axis domain and tick array so side-by-side
 * charts always share an identical visual scale across every zoom mode.
 */
function computeSharedNumericYAxis(
  minVal: number,
  maxVal: number,
  startAtZero: boolean
): AxisConfig {
  const safeMax = Number.isFinite(maxVal) ? maxVal : 10;
  const safeMin = Number.isFinite(minVal) ? minVal : 0;
  const span = Math.max(1, startAtZero ? safeMax : safeMax - safeMin);
  const pad = startAtZero ? Math.max(1, Math.ceil(span * 0.1)) : Math.max(1, Math.ceil(span * 0.14));

  const targetMin = startAtZero ? 0 : Math.max(0, safeMin - pad);
  const targetMax = Math.max(targetMin + 4, safeMax + pad);
  const roughSpan = Math.max(4, targetMax - targetMin);

  const candidates = [1, 2, 5, 10, 15, 20, 25];
  const step = candidates.find((c) => roughSpan / c <= 6) ?? Math.ceil(roughSpan / 5 / 5) * 5;

  const domainMin = startAtZero ? 0 : Math.max(0, Math.floor(targetMin / step) * step);
  const domainMax = Math.max(domainMin + step * 2, Math.ceil(targetMax / step) * step);

  const ticks: number[] = [];
  for (let v = domainMin; v <= domainMax; v += step) {
    ticks.push(v);
  }
  return { domain: [domainMin, domainMax], ticks };
}

/**
 * Semantic Unit Groups for Dual Y-Axis Logic:
 * - Group A (Goals & Value): Goals Scored, Goals Conceded, Cum. xG, Cum. xGA, Points
 * - Group B (Volume & Actions): Total Shots, Shots on Target, Corners, Fouls
 * Dual Y-Axes only activate when active metrics span BOTH Group A and Group B.
 */
const GROUP_A_GOALS_AND_VALUE = new Set<TeamMetricKey>([
  "cum_goals",
  "cum_conceded",
  "cum_xg",
  "cum_axg",
  "cum_points",
]);

const GROUP_B_VOLUME_AND_ACTIONS = new Set<TeamMetricKey>([
  "cum_shots_total",
  "cum_shots_on_target",
  "cum_corners",
  "cum_fouls",
]);

const DEFAULT_METRIC_PEAKS: Record<TeamMetricKey, number> = {
  cum_xg: 10,
  cum_axg: 10,
  cum_goals: 10,
  cum_conceded: 10,
  cum_points: 25,
  cum_shots_total: 120,
  cum_shots_on_target: 45,
  cum_corners: 50,
  cum_fouls: 90,
};

/**
 * Classic high-contrast black-and-white stitched Telstar-style football SVG graphic.
 * Includes a theme-aware outer ring colored to match the parent series line.
 */
const ClassicFootballGraphic: React.FC<{
  r: number;
  seriesColor: string;
  isDark?: boolean;
  isActive?: boolean;
  spinClassName?: string;
  spinDurationMs?: number;
}> = ({
  r,
  seriesColor,
  isDark = false,
  isActive = false,
  spinClassName,
  spinDurationMs,
}) => {
  return (
    <g>
      <circle
        r={r + 1.6}
        fill={isDark ? "#0f172a" : "#ffffff"}
        stroke={isActive ? (isDark ? "#ffffff" : "#0f172a") : seriesColor}
        strokeWidth={isActive ? 2.2 : 1.5}
      />
      <circle r={r} fill="#f8fafc" stroke="#0f172a" strokeWidth={0.9} />
      <g
        className={spinClassName}
        style={
          spinDurationMs
            ? {
                animationDuration: `${spinDurationMs}ms`,
              }
            : undefined
        }
      >
        <line x1={0} y1={-r * 0.42} x2={0} y2={-r * 0.95} stroke="#0f172a" strokeWidth={0.85} />
        <line
          x1={r * 0.4}
          y1={-r * 0.12}
          x2={r * 0.9}
          y2={-r * 0.28}
          stroke="#0f172a"
          strokeWidth={0.85}
        />
        <line
          x1={r * 0.25}
          y1={r * 0.36}
          x2={r * 0.56}
          y2={r * 0.8}
          stroke="#0f172a"
          strokeWidth={0.85}
        />
        <line
          x1={-r * 0.25}
          y1={r * 0.36}
          x2={-r * 0.56}
          y2={r * 0.8}
          stroke="#0f172a"
          strokeWidth={0.85}
        />
        <line
          x1={-r * 0.4}
          y1={-r * 0.12}
          x2={-r * 0.9}
          y2={-r * 0.28}
          stroke="#0f172a"
          strokeWidth={0.85}
        />
        <path
          d={`M ${-r * 0.28} ${-r * 0.92} Q 0 ${-r * 0.72} ${r * 0.28} ${-r * 0.92} Q 0 ${-r * 1.02} ${-r * 0.28} ${-r * 0.92} Z`}
          fill="#0f172a"
        />
        <path
          d={`M ${r * 0.82} ${-r * 0.48} L ${r * 0.72} ${-r * 0.12} L ${r * 0.95} ${-r * 0.08} Z`}
          fill="#0f172a"
        />
        <path
          d={`M ${-r * 0.82} ${-r * 0.48} L ${-r * 0.72} ${-r * 0.12} L ${-r * 0.95} ${-r * 0.08} Z`}
          fill="#0f172a"
        />
        <path
          d={`M ${r * 0.35} ${r * 0.85} L ${r * 0.65} ${r * 0.62} L ${r * 0.72} ${r * 0.78} Z`}
          fill="#0f172a"
        />
        <path
          d={`M ${-r * 0.35} ${r * 0.85} L ${-r * 0.65} ${r * 0.62} L ${-r * 0.72} ${r * 0.78} Z`}
          fill="#0f172a"
        />
        <polygon
          points={`0,${-r * 0.44} ${r * 0.42},${-r * 0.13} ${r * 0.26},${r * 0.38} ${-r * 0.26},${r * 0.38} ${-r * 0.42},${-r * 0.13}`}
          fill="#0f172a"
        />
      </g>
      <circle cx={-r * 0.28} cy={-r * 0.3} r={r * 0.16} fill="#ffffff" opacity={0.65} />
    </g>
  );
};

interface SynchronizedBounceKinematics {
  bouncePath: string;
  keyTimes: string;
  keyPoints: string;
  nodeArrivalRatios: number[];
}

function estimateQuadraticCurveLength(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number
): number {
  const steps = 10;
  let length = 0;
  let prevX = x0;
  let prevY = y0;

  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const inv = 1 - t;
    const bx = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
    const by = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
    length += Math.hypot(bx - prevX, by - prevY);
    prevX = bx;
    prevY = by;
  }

  return length;
}

function buildSynchronizedBounceKinematics(
  points: PointCoord[]
): SynchronizedBounceKinematics {
  if (points.length === 0) {
    return {
      bouncePath: "",
      keyTimes: "0;1",
      keyPoints: "0;1",
      nodeArrivalRatios: [],
    };
  }

  if (points.length === 1) {
    const p = points[0];
    return {
      bouncePath: `M ${p.x} ${p.y - 16} Q ${p.x} ${p.y - 22} ${p.x} ${p.y}`,
      keyTimes: "0;1",
      keyPoints: "0;1",
      nodeArrivalRatios: [0],
    };
  }

  const bounceApexOffset = 20;
  const segments: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];

  const cumLineLengths: number[] = [0];
  const cumBounceLengths: number[] = [0];

  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];

    const segLineLen = Math.max(1, Math.hypot(next.x - curr.x, next.y - curr.y));
    cumLineLengths.push(cumLineLengths[i] + segLineLen);

    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2 - bounceApexOffset;
    segments.push(
      `Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
    );

    const segBounceLen = Math.max(
      1,
      estimateQuadraticCurveLength(curr.x, curr.y, midX, midY, next.x, next.y)
    );
    cumBounceLengths.push(cumBounceLengths[i] + segBounceLen);
  }

  const totalLineLen = cumLineLengths[cumLineLengths.length - 1] || 1;
  const totalBounceLen = cumBounceLengths[cumBounceLengths.length - 1] || 1;

  const nodeArrivalRatios = cumLineLengths.map((len, idx) => {
    if (idx === 0) return 0;
    if (idx === cumLineLengths.length - 1) return 1;
    return len / totalLineLen;
  });

  const bounceDistanceRatios = cumBounceLengths.map((len, idx) => {
    if (idx === 0) return 0;
    if (idx === cumBounceLengths.length - 1) return 1;
    return len / totalBounceLen;
  });

  return {
    bouncePath: segments.join(" "),
    keyTimes: nodeArrivalRatios.map((r) => r.toFixed(4)).join(";"),
    keyPoints: bounceDistanceRatios.map((r) => r.toFixed(4)).join(";"),
    nodeArrivalRatios,
  };
}

function getSeriesAnimDurationMs(
  dataRows: Array<Record<string, unknown>>,
  dataKey: string,
  maxVisibleGW: number
): number {
  let validCount = 0;
  for (let i = 0; i < dataRows.length; i++) {
    const gw = Number(dataRows[i]?.gamesPlayed ?? i + 1);
    if (gw > maxVisibleGW) continue;
    const v = dataRows[i]?.[dataKey];
    if (v !== null && v !== undefined && !Number.isNaN(Number(v))) {
      validCount++;
    }
  }
  return Math.max(2400, Math.min(6000, Math.max(1, validCount - 1) * 250));
}

export const TrajectoryChart: React.FC<TrajectoryChartProps> = ({
  teams,
  selectedTeamIds,
  trajectories,
  viewMode: controlledViewMode,
  onViewModeChange,
  onToggleTeam,
  isExpanded = false,
  onToggleExpand,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [internalViewMode, setInternalViewMode] = useState<ViewMode>("comparison");
  const viewMode = controlledViewMode ?? internalViewMode;

  const handleSetViewMode = (mode: ViewMode) => {
    if (onViewModeChange) {
      onViewModeChange(mode);
    } else {
      setInternalViewMode(mode);
    }
  };

  // Comparison layout: defaults to Side-by-Side with one-click Combined toggle
  const [comparisonLayout, setComparisonLayout] = useState<ComparisonLayout>("side_by_side");

  // Zoom control (Rolling 8, Season-to-Date, Full Season)
  const [zoomMode, setZoomMode] = useState<TrajectoryZoomMode>("season_to_date");

  // Comparison mode metric state
  const [activeComparisonMetric, setActiveComparisonMetric] = useState<MetricType>("PTS");

  // Team Metrics mode states
  const [activeMetricKeys, setActiveMetricKeys] = useState<TeamMetricKey[]>(DEFAULT_ACTIVE_METRICS);
  const [teamMetrics, setTeamMetrics] = useState<TeamMetricPoint[]>([]);
  const [metricsLoading, setMetricsLoading] = useState<boolean>(false);

  // Baseline comparison layer toggles in Team Metrics mode
  const [showCurrentProgress, setShowCurrentProgress] = useState<boolean>(true);
  const [showLastYearPace, setShowLastYearPace] = useState<boolean>(false);
  const [showSameOpponents, setShowSameOpponents] = useState<boolean>(false);

  // Animation key counter to trigger progressive line-draw and travelling football bounce
  const [bounceAnimKey, setBounceAnimKey] = useState<number>(1);
  const [skipAnimForExpand, setSkipAnimForExpand] = useState<boolean>(false);
  const prevExpandedRef = useRef<boolean>(isExpanded);

  // Coordinate buffer populated synchronously during Recharts dot rendering
  const seriesCoordsRef = useRef<Record<string, PointCoord[]>>({});

  useEffect(() => {
    if (prevExpandedRef.current !== isExpanded) {
      prevExpandedRef.current = isExpanded;
      seriesCoordsRef.current = {};
      setSkipAnimForExpand(true);
      return;
    }
    seriesCoordsRef.current = {};
    setSkipAnimForExpand(false);
    setBounceAnimKey((prev) => prev + 1);
  }, [
    isExpanded,
    viewMode,
    comparisonLayout,
    selectedTeamIds,
    activeComparisonMetric,
    activeMetricKeys,
    zoomMode,
  ]);

  const primaryTeamId = selectedTeamIds[0] ?? teams[0]?.id ?? 57;
  const primaryTeam = useMemo(
    () => teams.find((t) => t.id === primaryTeamId) ?? teams[0],
    [teams, primaryTeamId]
  );

  // Fetch team detailed stats when in team_metrics mode or when primary team changes
  useEffect(() => {
    if (viewMode !== "team_metrics" || !primaryTeam) return;

    let isMounted = true;
    setMetricsLoading(true);

    fetchTeamMetrics(supabase, primaryTeam.name)
      .then((data) => {
        if (isMounted) {
          seriesCoordsRef.current = {};
          setTeamMetrics(data);
          setMetricsLoading(false);
          setBounceAnimKey((prev) => prev + 1);
        }
      })
      .catch((err) => {
        console.error("Failed to load detailed team stats:", err);
        if (isMounted) setMetricsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [viewMode, primaryTeam?.name]);

  const handleToggleMetricKey = (key: TeamMetricKey) => {
    setActiveMetricKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllMetrics = () => {
    setActiveMetricKeys(TEAM_METRIC_CHIPS.map((c) => c.key));
  };

  const handleResetMetrics = () => {
    setActiveMetricKeys(DEFAULT_ACTIVE_METRICS);
  };

  const singleActiveChip = useMemo(() => {
    if (viewMode === "team_metrics" && activeMetricKeys.length === 1) {
      return TEAM_METRIC_CHIPS.find((c) => c.key === activeMetricKeys[0]);
    }
    return undefined;
  }, [viewMode, activeMetricKeys]);

  const hasAdvancedRawMetrics = useMemo(() => {
    return teamMetrics.some(
      (pt) =>
        pt.match_xg !== null ||
        pt.match_axg !== null ||
        pt.match_shots_total !== null ||
        pt.match_shots_on_target !== null ||
        pt.match_corners !== null ||
        pt.match_fouls !== null
    );
  }, [teamMetrics]);

  const isTeamMetricsRebuilding =
    viewMode === "team_metrics" && !metricsLoading && !hasAdvancedRawMetrics;

  // Theme-aware chart chrome colors (WCAG AA on Light and Dark cards)
  const gridStroke = isDark ? "#1e293b" : "#cbd5e1";
  const axisStroke = isDark ? "#64748b" : "#475569";
  const axisTickColor = isDark ? "#94a3b8" : "#334155";
  const cursorStroke = isDark ? "#475569" : "#94a3b8";

  // ---------------------------------------------------------------------------
  // 1. Comparison Mode Chart Data & Shared Y-Axis Scale
  // ---------------------------------------------------------------------------
  const activeTeams = useMemo(() => {
    return teams.filter((t) => selectedTeamIds.includes(t.id));
  }, [teams, selectedTeamIds]);

  const comparisonColorByTeamId = useMemo(() => {
    const map = new Map<number, string>();
    const hexDistance = (a: string, b: string) => {
      const parse = (hex: string) => {
        const clean = hex.replace("#", "");
        const n = parseInt(clean, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };
      if (!/^#[0-9a-fA-F]{6}$/.test(a) || !/^#[0-9a-fA-F]{6}$/.test(b)) return 999;
      const [r1, g1, b1] = parse(a);
      const [r2, g2, b2] = parse(b);
      return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
    };

    activeTeams.forEach((team, idx) => {
      let color = getAccessibleTeamColor(team.id, idx, isDark);
      if (comparisonLayout === "combined" && idx === 1 && activeTeams[0]) {
        const firstColor = map.get(activeTeams[0].id) ?? getAccessibleTeamColor(activeTeams[0].id, 0, isDark);
        if (hexDistance(firstColor, color) < 110) {
          color = isDark ? "#00D2FC" : "#0369A1";
        }
      }
      map.set(team.id, color);
    });
    return map;
  }, [activeTeams, comparisonLayout, isDark]);

  const maxComparisonGamesPlayed = useMemo(() => {
    let maxGP = 1;
    trajectories.forEach((traj) => {
      if (!selectedTeamIds.includes(traj.team_id)) return;
      if (traj.games_played > maxGP) {
        maxGP = traj.games_played;
      }
    });
    return maxGP;
  }, [trajectories, selectedTeamIds]);

  const latestValueByTeamId = useMemo(() => {
    const map = new Map<number, { value: number; gamesPlayed: number }>();
    trajectories.forEach((traj) => {
      if (!selectedTeamIds.includes(traj.team_id)) return;
      const value =
        activeComparisonMetric === "PTS"
          ? traj.cumulative_points
          : activeComparisonMetric === "GF"
          ? traj.cumulative_goals_for
          : traj.cumulative_goals_against;
      const prev = map.get(traj.team_id);
      if (!prev || traj.games_played >= prev.gamesPlayed) {
        map.set(traj.team_id, { value, gamesPlayed: traj.games_played });
      }
    });
    return map;
  }, [trajectories, selectedTeamIds, activeComparisonMetric]);

  const comparisonChartData = useMemo(() => {
    const slots: Array<Record<string, number>> = Array.from({ length: 38 }, (_, i) => ({
      gamesPlayed: i + 1,
    }));

    trajectories.forEach((traj) => {
      if (!selectedTeamIds.includes(traj.team_id)) return;
      const index = traj.games_played - 1;
      const slot = slots[index];
      if (!slot) return;

      if (activeComparisonMetric === "PTS") {
        slot[`team_${traj.team_id}_current`] = traj.cumulative_points;
        if (traj.baseline_points !== null) {
          slot[`team_${traj.team_id}_baseline`] = traj.baseline_points;
        }
        if (traj.same_opponent_points !== null) {
          slot[`team_${traj.team_id}_sameOpponent`] = traj.same_opponent_points;
        }
      } else if (activeComparisonMetric === "GF") {
        slot[`team_${traj.team_id}_current`] = traj.cumulative_goals_for;
        if (traj.baseline_goals_for !== null) {
          slot[`team_${traj.team_id}_baseline`] = traj.baseline_goals_for;
        }
        if (traj.same_opponent_goals_for !== null) {
          slot[`team_${traj.team_id}_sameOpponent`] = traj.same_opponent_goals_for;
        }
      } else {
        slot[`team_${traj.team_id}_current`] = traj.cumulative_goals_against;
        if (traj.baseline_goals_against !== null) {
          slot[`team_${traj.team_id}_baseline`] = traj.baseline_goals_against;
        }
        if (traj.same_opponent_goals_against !== null) {
          slot[`team_${traj.team_id}_sameOpponent`] = traj.same_opponent_goals_against;
        }
      }
    });

    return slots;
  }, [trajectories, selectedTeamIds, activeComparisonMetric]);

  // Rolling 8 X-Axis window with a guaranteed +1 matchweek trailing buffer slot
  const comparisonRollingEndGW = Math.max(1, maxComparisonGamesPlayed);
  const comparisonRollingStartGW = Math.max(1, comparisonRollingEndGW - 7);

  const comparisonXDomain: [number, number] = useMemo(() => {
    if (zoomMode === "rolling_8") {
      // Trailing empty week slot guarantees the final dot never sits on the right border
      return [comparisonRollingStartGW, comparisonRollingEndGW + 1];
    }
    if (zoomMode === "season_to_date") {
      return [1, Math.max(5, Math.min(39, maxComparisonGamesPlayed + 1))];
    }
    return [1, 38];
  }, [zoomMode, comparisonRollingStartGW, comparisonRollingEndGW, maxComparisonGamesPlayed]);

  const visibleComparisonChartData = useMemo(() => {
    if (zoomMode === "rolling_8") {
      return comparisonChartData.filter(
        (row) =>
          row.gamesPlayed >= comparisonRollingStartGW &&
          row.gamesPlayed <= comparisonRollingEndGW
      );
    }
    if (zoomMode === "season_to_date") {
      return comparisonChartData.filter(
        (row) => row.gamesPlayed <= maxComparisonGamesPlayed
      );
    }
    return comparisonChartData;
  }, [comparisonChartData, zoomMode, comparisonRollingStartGW, comparisonRollingEndGW, maxComparisonGamesPlayed]);

  const comparisonXTicks = useMemo(() => {
    if (zoomMode !== "rolling_8") return undefined;
    const ticks: number[] = [];
    for (let gw = comparisonRollingStartGW; gw <= comparisonRollingEndGW; gw++) {
      ticks.push(gw);
    }
    return ticks;
  }, [zoomMode, comparisonRollingStartGW, comparisonRollingEndGW]);

  // Shared numeric Y-axis computed strictly across ALL activeTeams for EVERY zoom mode
  const comparisonYAxis: AxisConfig = useMemo(() => {
    let minVal = Infinity;
    let maxVal = -Infinity;

    const rowsToScan =
      zoomMode === "rolling_8" ? visibleComparisonChartData : comparisonChartData;

    rowsToScan.forEach((row) => {
      activeTeams.forEach((team) => {
        const keys = [`team_${team.id}_current`];
        if (!team.isPromoted) {
          keys.push(`team_${team.id}_baseline`, `team_${team.id}_sameOpponent`);
        }
        keys.forEach((k) => {
          const val = row[k];
          if (typeof val === "number" && !Number.isNaN(val)) {
            minVal = Math.min(minVal, val);
            maxVal = Math.max(maxVal, val);
          }
        });
      });
    });

    if (minVal === Infinity || maxVal === -Infinity) {
      return computeSharedNumericYAxis(0, activeComparisonMetric === "PTS" ? 10 : 4, true);
    }

    return computeSharedNumericYAxis(minVal, maxVal, zoomMode !== "rolling_8");
  }, [
    zoomMode,
    visibleComparisonChartData,
    comparisonChartData,
    activeTeams,
    activeComparisonMetric,
  ]);

  const comparisonYLabel =
    activeComparisonMetric === "PTS"
      ? "Points"
      : activeComparisonMetric === "GF"
      ? "Goals Scored"
      : "Goals Conceded";

  const comparisonUnitSuffix = activeComparisonMetric === "PTS" ? "pts" : "goals";

  // ---------------------------------------------------------------------------
  // 2. Team Metrics Mode Chart Data & Semantic Dual Y-Axis Logic
  // ---------------------------------------------------------------------------
  const completedTeamMetricsCount = useMemo(
    () => teamMetrics.filter((pt) => pt.is_completed).length,
    [teamMetrics]
  );

  const maxTeamMetricsGamesPlayed = completedTeamMetricsCount > 0 ? completedTeamMetricsCount : 1;
  const teamMetricsRollingEndGW = Math.max(1, maxTeamMetricsGamesPlayed);
  const teamMetricsRollingStartGW = Math.max(1, teamMetricsRollingEndGW - 7);

  const minVisibleTeamMetricsGW =
    zoomMode === "rolling_8" ? teamMetricsRollingStartGW : 1;
  const maxVisibleTeamMetricsGW =
    zoomMode === "rolling_8"
      ? teamMetricsRollingEndGW
      : zoomMode === "season_to_date"
      ? Math.max(5, Math.min(39, maxTeamMetricsGamesPlayed + 1))
      : 38;

  const metricAxisConfig = useMemo(() => {
    const peakByKey: Record<TeamMetricKey, number> = { ...DEFAULT_METRIC_PEAKS };
    const minByKey: Record<TeamMetricKey, number> = {} as Record<TeamMetricKey, number>;

    activeMetricKeys.forEach((key) => {
      let minForKey = Infinity;
      let maxForKey = -Infinity;
      teamMetrics.forEach((pt) => {
        if (pt.gameweek < minVisibleTeamMetricsGW || pt.gameweek > maxVisibleTeamMetricsGW) return;
        if (showCurrentProgress && typeof pt[key] === "number") {
          const v = pt[key] as number;
          minForKey = Math.min(minForKey, v);
          maxForKey = Math.max(maxForKey, v);
        }
        if (showLastYearPace && !primaryTeam?.isPromoted) {
          const baseVal = pt[`${key}_baseline` as keyof TeamMetricPoint];
          if (typeof baseVal === "number") {
            minForKey = Math.min(minForKey, baseVal);
            maxForKey = Math.max(maxForKey, baseVal);
          }
        }
        if (showSameOpponents && !primaryTeam?.isPromoted) {
          const eqVal = pt[`${key}_same_opp` as keyof TeamMetricPoint];
          if (typeof eqVal === "number") {
            minForKey = Math.min(minForKey, eqVal);
            maxForKey = Math.max(maxForKey, eqVal);
          }
        }
      });

      peakByKey[key] = maxForKey > 0 ? maxForKey : DEFAULT_METRIC_PEAKS[key];
      minByKey[key] = minForKey !== Infinity ? minForKey : 0;
    });

    const groupAKeys = activeMetricKeys.filter((k) => GROUP_A_GOALS_AND_VALUE.has(k));
    const groupBKeys = activeMetricKeys.filter((k) => GROUP_B_VOLUME_AND_ACTIONS.has(k));
    const spansBothGroups = groupAKeys.length > 0 && groupBKeys.length > 0;

    const axisByKey: Record<string, AxisSide> = {};
    let leftKeys: TeamMetricKey[] = [];
    let rightKeys: TeamMetricKey[] = [];

    if (spansBothGroups) {
      leftKeys = groupAKeys;
      rightKeys = groupBKeys;
      leftKeys.forEach((k) => {
        axisByKey[k] = "left";
      });
      rightKeys.forEach((k) => {
        axisByKey[k] = "right";
      });
    } else {
      leftKeys = [...activeMetricKeys];
      rightKeys = [];
      leftKeys.forEach((k) => {
        axisByKey[k] = "left";
      });
    }

    const leftMax = leftKeys.length > 0 ? Math.max(...leftKeys.map((k) => peakByKey[k])) : 10;
    const rightMax = rightKeys.length > 0 ? Math.max(...rightKeys.map((k) => peakByKey[k])) : 10;
    const leftMin = leftKeys.length > 0 ? Math.min(...leftKeys.map((k) => minByKey[k] ?? 0)) : 0;
    const rightMin = rightKeys.length > 0 ? Math.min(...rightKeys.map((k) => minByKey[k] ?? 0)) : 0;

    const leftAxis = computeSharedNumericYAxis(leftMin, leftMax, zoomMode !== "rolling_8");
    const rightAxis = computeSharedNumericYAxis(rightMin, rightMax, zoomMode !== "rolling_8");

    const leftChips = TEAM_METRIC_CHIPS.filter((c) => leftKeys.includes(c.key));
    const rightChips = TEAM_METRIC_CHIPS.filter((c) => rightKeys.includes(c.key));

    const leftColor = leftChips[0]
      ? getAccessibleChipColor(leftChips[0].key, leftChips[0].color, isDark)
      : axisTickColor;
    const rightColor = rightChips[0]
      ? getAccessibleChipColor(rightChips[0].key, rightChips[0].color, isDark)
      : axisTickColor;

    const leftLabel =
      leftChips.length > 0
        ? `${leftChips.map((c) => c.shortLabel).join(" · ")} (Total)`
        : "Total";
    const rightLabel =
      rightChips.length > 0
        ? `${rightChips.map((c) => c.shortLabel).join(" · ")} (Total)`
        : "";

    return {
      axisByKey,
      leftKeys,
      rightKeys,
      leftChips,
      rightChips,
      leftDomain: leftAxis.domain,
      rightDomain: rightAxis.domain,
      leftColor,
      rightColor,
      leftLabel,
      rightLabel,
      hasMultiMetricRightAxis: rightKeys.length > 0,
    };
  }, [
    activeMetricKeys,
    teamMetrics,
    minVisibleTeamMetricsGW,
    maxVisibleTeamMetricsGW,
    zoomMode,
    showCurrentProgress,
    showLastYearPace,
    showSameOpponents,
    primaryTeam?.isPromoted,
    isDark,
    axisTickColor,
  ]);

  const maxSingleMatchMetricValue = useMemo(() => {
    if (!singleActiveChip) return 2;
    let maxMatchVal = 2;
    teamMetrics.forEach((pt) => {
      if (pt.gameweek < minVisibleTeamMetricsGW || pt.gameweek > maxVisibleTeamMetricsGW) return;
      const rawMatchVal = pt[singleActiveChip.matchKey];
      if (typeof rawMatchVal === "number" && rawMatchVal > maxMatchVal) {
        maxMatchVal = rawMatchVal;
      }
    });
    return maxMatchVal;
  }, [teamMetrics, minVisibleTeamMetricsGW, maxVisibleTeamMetricsGW, singleActiveChip]);

  const teamMetricsChartData = useMemo(() => {
    const slots: Array<Record<string, unknown>> = Array.from({ length: 38 }, (_, i) => ({
      gamesPlayed: i + 1,
    }));

    teamMetrics.forEach((pt) => {
      const idx = pt.gameweek - 1;
      if (slots[idx]) {
        slots[idx] = {
          ...slots[idx],
          ...pt,
        };
      }
    });

    return slots;
  }, [teamMetrics]);

  // Team Metrics X-axis domain with +1 trailing buffer slot in Rolling 8 mode
  const teamMetricsXDomain: [number, number] = [
    minVisibleTeamMetricsGW,
    zoomMode === "rolling_8" ? teamMetricsRollingEndGW + 1 : maxVisibleTeamMetricsGW,
  ];

  const visibleTeamMetricsChartData = useMemo(() => {
    if (zoomMode === "rolling_8") {
      return teamMetricsChartData.filter(
        (row) =>
          Number(row.gamesPlayed) >= teamMetricsRollingStartGW &&
          Number(row.gamesPlayed) <= teamMetricsRollingEndGW
      );
    }
    if (zoomMode === "season_to_date") {
      return teamMetricsChartData.filter(
        (row) => Number(row.gamesPlayed) <= maxTeamMetricsGamesPlayed
      );
    }
    return teamMetricsChartData;
  }, [teamMetricsChartData, zoomMode, teamMetricsRollingStartGW, teamMetricsRollingEndGW, maxTeamMetricsGamesPlayed]);

  const teamMetricsXTicks = useMemo(() => {
    if (zoomMode !== "rolling_8") return undefined;
    const ticks: number[] = [];
    for (let gw = teamMetricsRollingStartGW; gw <= teamMetricsRollingEndGW; gw++) {
      ticks.push(gw);
    }
    return ticks;
  }, [zoomMode, teamMetricsRollingStartGW, teamMetricsRollingEndGW]);

  const singleMatchRightYDomain: [number, number] = [
    0,
    Math.max(4, Math.ceil(maxSingleMatchMetricValue * 1.45)),
  ];

  // ---------------------------------------------------------------------------
  // 3. Shared Render Helpers
  // ---------------------------------------------------------------------------
  const renderFootballNode = (
    dotProps: { cx?: number; cy?: number; index?: number; value?: unknown; payload?: Record<string, unknown> },
    seriesId: string,
    seriesColor: string,
    maxVisibleGW: number,
    dataRows: Array<Record<string, unknown>>,
    dataKey: string,
    totalDurationMs: number
  ) => {
    const { cx, cy, index = 0, value } = dotProps;
    if (
      typeof cx !== "number" ||
      typeof cy !== "number" ||
      Number.isNaN(cx) ||
      Number.isNaN(cy) ||
      value === null ||
      value === undefined
    ) {
      return <g key={`empty-${seriesId}-${index}`} />;
    }

    const gameweek = Number(dotProps?.payload?.gamesPlayed ?? index + 1);
    if (gameweek > maxVisibleGW) {
      return <g key={`clipped-${seriesId}-${index}`} />;
    }

    const validIndices: number[] = [];
    for (let i = 0; i < dataRows.length; i++) {
      const gw = Number(dataRows[i]?.gamesPlayed ?? i + 1);
      if (gw > maxVisibleGW) continue;
      const v = dataRows[i]?.[dataKey];
      if (v !== null && v !== undefined && !Number.isNaN(Number(v))) {
        validIndices.push(i);
      }
    }

    if (validIndices.length === 0) {
      return <g key={`no-valid-${seriesId}-${index}`} />;
    }

    const firstValidIndex = validIndices[0];
    const lastValidIndex = validIndices[validIndices.length - 1];
    const totalPoints = validIndices.length;
    const pointOrder = validIndices.indexOf(index);

    if (index === firstValidIndex || !seriesCoordsRef.current[seriesId]) {
      seriesCoordsRef.current[seriesId] = [];
    }
    seriesCoordsRef.current[seriesId].push({ x: cx, y: cy, index });

    const recordedPoints = seriesCoordsRef.current[seriesId] || [];

    let arrivalRatio = totalPoints > 1 ? pointOrder / (totalPoints - 1) : 0;
    if (recordedPoints.length > 1 && pointOrder > 0) {
      let partialLen = 0;
      for (let i = 0; i < recordedPoints.length - 1; i++) {
        partialLen += Math.hypot(
          recordedPoints[i + 1].x - recordedPoints[i].x,
          recordedPoints[i + 1].y - recordedPoints[i].y
        );
      }
      const avgSegLen = partialLen / (recordedPoints.length - 1);
      const estTotalLen = Math.max(1, avgSegLen * (totalPoints - 1));
      arrivalRatio = Math.min(1, partialLen / estTotalLen);
    }

    const revealDelayMs = Math.round(arrivalRatio * totalDurationMs);
    const isFinalNode = index === lastValidIndex;

    const kinematics = isFinalNode ? buildSynchronizedBounceKinematics(recordedPoints) : null;

    return (
      <g key={`fb-series-${seriesId}-${bounceAnimKey}-${index}`}>
        <g
          transform={`translate(${cx}, ${cy})`}
          className="football-node-reveal"
          style={{
            animationDelay: `${revealDelayMs}ms`,
          }}
        >
          <ClassicFootballGraphic r={5.4} seriesColor={seriesColor} isDark={isDark} />
        </g>

        {isFinalNode && kinematics && kinematics.bouncePath && (
          <g
            className="football-traveller-wrapper"
            style={{
              animationDuration: `${totalDurationMs + 250}ms`,
            }}
          >
            <animateMotion
              dur={`${totalDurationMs}ms`}
              repeatCount="1"
              fill="freeze"
              calcMode="linear"
              keyTimes={kinematics.keyTimes}
              keyPoints={kinematics.keyPoints}
              path={kinematics.bouncePath}
            />
            <ClassicFootballGraphic
              r={6.4}
              seriesColor={seriesColor}
              isDark={isDark}
              spinClassName="football-travel-spin"
              spinDurationMs={totalDurationMs}
            />
          </g>
        )}
      </g>
    );
  };

  const renderComparisonChart = (
    teamsToPlot: TeamOption[],
    chartKeySuffix: string,
    heightClass: string
  ) => {
    const metricLabel =
      activeComparisonMetric === "PTS"
        ? "PTS"
        : activeComparisonMetric === "GF"
        ? "GF"
        : "GA";
    const maxVisibleCompGW =
      zoomMode === "rolling_8" ? comparisonRollingEndGW : comparisonXDomain[1];

    return (
      <div className={`w-full min-w-0 ${heightClass}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            key={`comp-${chartKeySuffix}-${isExpanded ? "exp" : "def"}-${bounceAnimKey}`}
            data={visibleComparisonChartData}
            margin={{ top: 18, right: 24, left: 6, bottom: 24 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.85} />
            <XAxis
              dataKey="gamesPlayed"
              type="number"
              domain={comparisonXDomain}
              ticks={comparisonXTicks}
              padding={{ left: 12, right: 16 }}
              allowDecimals={false}
              allowDataOverflow={true}
              stroke={axisStroke}
              tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
              tickCount={
                zoomMode === "rolling_8"
                  ? comparisonXTicks?.length ?? 8
                  : zoomMode === "season_to_date"
                  ? Math.min(12, comparisonXDomain[1])
                  : 10
              }
              label={{
                value: "Matches Played",
                position: "insideBottom",
                offset: -14,
                fill: axisTickColor,
                style: { fontSize: 11, fontWeight: 600 },
              }}
            />
            <YAxis
              type="number"
              domain={comparisonYAxis.domain}
              ticks={comparisonYAxis.ticks}
              allowDecimals={false}
              allowDataOverflow={true}
              stroke={axisStroke}
              width={48}
              tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
              label={{
                value: comparisonYLabel,
                angle: -90,
                position: "insideLeft",
                offset: 10,
                fill: axisTickColor,
                style: { fontSize: 11, fontWeight: 600, textAnchor: "middle" },
              }}
            />
            <Tooltip
              cursor={{ stroke: cursorStroke, strokeWidth: 1, strokeDasharray: "4 4" }}
              content={({ active, payload, label }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="z-50 rounded-xl border border-slate-300/90 bg-white/95 p-3 text-slate-900 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-brand-stadium/95 dark:text-slate-100 dark:shadow-2xl">
                      <p className="mb-2 border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:text-slate-300">
                        Matchday {label}
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {payload.map((entry, index) => (
                          <div
                            key={`item-${index}`}
                            className="flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300 dark:border-slate-600"
                                style={{ backgroundColor: String(entry.color || "") }}
                              />
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {entry.name}:
                              </span>
                            </div>
                            <span className="font-mono font-bold text-slate-950 dark:text-white">
                              {entry.value} {comparisonUnitSuffix}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            {teamsToPlot.map((team) => {
              const colorIndex = activeTeams.findIndex((t) => t.id === team.id);
              const baseColor =
                comparisonColorByTeamId.get(team.id) ??
                getAccessibleTeamColor(team.id, colorIndex >= 0 ? colorIndex : 0, isDark);
              const dataKey = `team_${team.id}_current`;
              const seriesDurationMs = getSeriesAnimDurationMs(
                visibleComparisonChartData,
                dataKey,
                maxVisibleCompGW
              );
              const displayName = team.shortName || team.name;

              return (
                <React.Fragment key={team.id}>
                  <Line
                    type="monotone"
                    dataKey={dataKey}
                    name={`${displayName} (${metricLabel})`}
                    stroke={baseColor}
                    strokeWidth={3}
                    isAnimationActive={!skipAnimForExpand}
                    animationDuration={seriesDurationMs}
                    animationEasing="linear"
                    dot={
                      skipAnimForExpand
                        ? (dotProps: { cx?: number; cy?: number; index?: number; value?: unknown }) => {
                            if (
                              typeof dotProps.cx !== "number" ||
                              typeof dotProps.cy !== "number" ||
                              dotProps.value === null ||
                              dotProps.value === undefined
                            ) {
                              return <g key={`empty-static-${dotProps.index}`} />;
                            }
                            return (
                              <g
                                key={`static-${team.id}-${dotProps.index}`}
                                transform={`translate(${dotProps.cx}, ${dotProps.cy})`}
                              >
                                <ClassicFootballGraphic r={5.4} seriesColor={baseColor} isDark={isDark} />
                              </g>
                            );
                          }
                        : (dotProps) =>
                            renderFootballNode(
                              dotProps,
                              `comp-${chartKeySuffix}-${team.id}`,
                              baseColor,
                              maxVisibleCompGW,
                              visibleComparisonChartData,
                              dataKey,
                              seriesDurationMs
                            )
                    }
                    activeDot={(dotProps: { cx?: number; cy?: number }) => {
                      if (typeof dotProps.cx !== "number" || typeof dotProps.cy !== "number") {
                        return <g />;
                      }
                      return (
                        <g transform={`translate(${dotProps.cx}, ${dotProps.cy})`}>
                          <ClassicFootballGraphic
                            r={7.2}
                            seriesColor={baseColor}
                            isDark={isDark}
                            isActive={true}
                          />
                        </g>
                      );
                    }}
                    connectNulls
                  />
                  {!team.isPromoted && (
                    <>
                      <Line
                        type="monotone"
                        dataKey={`team_${team.id}_baseline`}
                        name={`${displayName} (Last Season)`}
                        stroke={baseColor}
                        strokeWidth={1.6}
                        strokeOpacity={0.78}
                        strokeDasharray="5 5"
                        isAnimationActive={!skipAnimForExpand}
                        dot={{ r: 2, fill: baseColor }}
                        connectNulls
                      />
                      <Line
                        type="monotone"
                        dataKey={`team_${team.id}_sameOpponent`}
                        name={`${displayName} (Same Opponents)`}
                        stroke={baseColor}
                        strokeWidth={1.6}
                        strokeOpacity={0.68}
                        strokeDasharray="2 3"
                        isAnimationActive={!skipAnimForExpand}
                        dot={{ r: 2, fill: baseColor }}
                        connectNulls
                      />
                    </>
                  )}
                </React.Fragment>
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  };

  const windowCaption =
    zoomMode === "rolling_8"
      ? `Rolling 8: GW ${
          viewMode === "comparison"
            ? `${comparisonRollingStartGW}–${comparisonRollingEndGW}`
            : `${teamMetricsRollingStartGW}–${teamMetricsRollingEndGW}`
        }`
      : zoomMode === "season_to_date"
      ? `Season-to-Date: GW 1–${
          viewMode === "comparison" ? maxComparisonGamesPlayed : maxTeamMetricsGamesPlayed
        }`
      : "Full Season: GW 1–38";

  const isMultiTeamComparison = viewMode === "comparison" && activeTeams.length >= 2;
  const showSideBySide = isMultiTeamComparison && comparisonLayout === "side_by_side";

  return (
    <section
      aria-label="Season trajectory chart"
      className="rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-sm shadow-sky-950/[0.04] backdrop-blur-md sm:p-6 dark:border-slate-800/90 dark:bg-brand-stadium/85 dark:shadow-none"
    >
      {/* Keyframes for progressive node reveal & spinning/bouncing travelling football (CLS = 0) */}
      <style>{`
        @keyframes footballNodeReveal {
          0% { opacity: 0; transform: scale(0.3); }
          65% { opacity: 1; transform: scale(1.18); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes footballTravelSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(1080deg); }
        }
        @keyframes footballTravellerFade {
          0%, 92% { opacity: 1; }
          100% { opacity: 0; }
        }
        .football-node-reveal > g {
          transform-box: fill-box;
          transform-origin: center;
          animation: footballNodeReveal 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
          animation-delay: inherit;
        }
        .football-travel-spin {
          transform-box: fill-box;
          transform-origin: center;
          animation: footballTravelSpin 2400ms linear 1 forwards;
        }
        .football-traveller-wrapper {
          pointer-events: none;
          animation: footballTravellerFade 2650ms ease-out 1 forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .football-node-reveal > g,
          .football-travel-spin {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
          .football-traveller-wrapper {
            display: none !important;
          }
        }
      `}</style>

      {/* Primary Toolbar: View Mode Switcher & Zoom Window */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-slate-800/80">
        <div
          role="group"
          aria-label="Chart mode"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-brand-black/80"
        >
          <button
            type="button"
            aria-pressed={viewMode === "comparison"}
            onClick={() => handleSetViewMode("comparison")}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
              viewMode === "comparison"
                ? "bg-brand-green-day text-white shadow-sm dark:bg-brand-green dark:text-brand-black"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
            }`}
          >
            Team Comparison
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "team_metrics"}
            onClick={() => handleSetViewMode("team_metrics")}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
              viewMode === "team_metrics"
                ? "bg-brand-green-day text-white shadow-sm dark:bg-brand-green dark:text-brand-black"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
            }`}
          >
            Team Metrics
          </button>
        </div>

        {!isTeamMetricsRebuilding && (
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Chart time window"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-brand-black/80"
            >
              {(
                [
                  { id: "rolling_8", label: "Rolling 8" },
                  { id: "season_to_date", label: "Season-to-Date" },
                  { id: "full_season", label: "Full Season" },
                ] as const
              ).map((opt) => {
                const active = zoomMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setZoomMode(opt.id)}
                    aria-pressed={active}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
                      active
                        ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-brand-stadium dark:text-white dark:ring-slate-700"
                        : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <span className="hidden font-mono text-xs font-semibold text-slate-600 sm:inline dark:text-slate-400">
              {windowCaption}
            </span>
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? "Collapse chart width" : "Expand chart width"}
                className={`hidden cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-cyan-day lg:inline-flex dark:focus-visible:ring-brand-cyan ${
                  isExpanded
                    ? "border-brand-green-day/45 bg-brand-green-day/12 text-brand-green-day hover:bg-brand-green-day/20 dark:border-brand-green/45 dark:bg-brand-green/15 dark:text-brand-green dark:hover:bg-brand-green/25"
                    : "border-slate-300/90 bg-white text-slate-800 hover:border-brand-cyan-day/60 hover:text-brand-cyan-day dark:border-slate-700 dark:bg-brand-black/80 dark:text-slate-200 dark:hover:border-brand-cyan/60 dark:hover:text-brand-cyan"
                }`}
              >
                {isExpanded ? (
                  <svg
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 14h6v6" />
                    <path d="M20 10h-6V4" />
                    <path d="M14 10l7-7" />
                    <path d="M3 21l7-7" />
                  </svg>
                ) : (
                  <svg
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M15 3h6v6" />
                    <path d="M9 21H3v-6" />
                    <path d="M21 3l-7 7" />
                    <path d="M3 21l7-7" />
                  </svg>
                )}
                <span>{isExpanded ? "Collapse" : "Expand"}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Inline Compact Club Pills when Expanded (keeps club switching inside the wide card) */}
      {isExpanded && onToggleTeam && teams.length > 0 && (
        <div
          role="group"
          aria-label="Quick club selector"
          className="mb-4 flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/85 px-2.5 py-2 dark:border-slate-800 dark:bg-brand-black/55"
        >
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Clubs:
          </span>
          {teams.map((club) => {
            const isSelected = selectedTeamIds.includes(club.id);
            const tla = resolveCanonicalTla(club);
            return (
              <button
                key={club.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggleTeam(club.id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day ${
                  isSelected
                    ? "border-brand-green-day bg-brand-green-day text-white shadow-xs dark:border-brand-green dark:bg-brand-green dark:text-brand-black"
                    : "border-slate-300/80 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-950 dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-white"
                }`}
              >
                <GenericTeamCrest team={club} size={14} />
                <span>{tla}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Empty State when detailed Team Metrics feed is being updated */}
      {isTeamMetricsRebuilding ? (
        <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/90 px-6 py-12 text-center dark:border-slate-700 dark:bg-brand-black/55">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-100/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-600 dark:bg-amber-400" />
            Feed Updating
          </span>

          <h3 className="mt-4 text-xl font-black tracking-tight text-slate-900 sm:text-2xl dark:text-white">
            Detailed Club Stats Updating
          </h3>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Per-match chance quality, shots, and corners are temporarily unavailable while we are
            updating our detailed match stats feed. Season Points, Goals Scored, and Goals Conceded
            remain live in Team Comparison.
          </p>

          <button
            type="button"
            onClick={() => handleSetViewMode("comparison")}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand-green-day px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#00692B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:bg-brand-green dark:text-brand-black dark:hover:bg-[#19D666]"
          >
            <span>Back to Team Comparison</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mode Specific Controls */}
          {viewMode === "comparison" ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <MetricToggle
                selectedMetric={activeComparisonMetric}
                onChange={setActiveComparisonMetric}
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Comparison chart layout"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/90 p-1 dark:border-slate-800 dark:bg-brand-black/80"
                >
                  {(
                    [
                      { id: "side_by_side", label: "Side-by-Side" },
                      { id: "combined", label: "Combined" },
                    ] as const
                  ).map((opt) => {
                    const active = comparisonLayout === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setComparisonLayout(opt.id)}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green-day dark:focus-visible:ring-brand-green ${
                          active
                            ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-brand-stadium dark:text-white dark:ring-slate-700"
                            : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {showSideBySide && (
                  <span className="inline-flex items-center rounded-full border border-brand-cyan-day/25 bg-brand-cyan-day/10 px-2.5 py-1 text-[11px] font-bold text-brand-cyan-day dark:border-brand-cyan/30 dark:bg-brand-cyan/15 dark:text-brand-cyan">
                    Shared Y-axis ({comparisonYAxis.domain[0]}–{comparisonYAxis.domain[1]})
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-brand-black/55">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {primaryTeam && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm dark:border-slate-700 dark:bg-brand-stadium">
                    <GenericTeamCrest team={primaryTeam} size={24} />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {primaryTeam.name}
                    </span>
                    {primaryTeam.isPromoted && (
                      <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                        Promoted
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-400">Lines:</span>
                  <label className="inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-800 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showCurrentProgress}
                      onChange={(e) => setShowCurrentProgress(e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-brand-green-day dark:accent-brand-green"
                    />
                    <span>This Season</span>
                  </label>

                  <label
                    className={`inline-flex select-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-800 transition-colors dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-200 ${
                      primaryTeam?.isPromoted
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:border-slate-300"
                    }`}
                    title={
                      primaryTeam?.isPromoted
                        ? "Newly promoted clubs do not have a prior Premier League season"
                        : "Same matchweek stage last season"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={showLastYearPace && !primaryTeam?.isPromoted}
                      disabled={Boolean(primaryTeam?.isPromoted)}
                      onChange={(e) => setShowLastYearPace(e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-brand-green-day disabled:cursor-not-allowed disabled:opacity-50 dark:accent-brand-green"
                    />
                    <span>Last Season</span>
                  </label>

                  <label
                    className={`inline-flex select-none items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-800 transition-colors dark:border-slate-700 dark:bg-brand-stadium dark:text-slate-200 ${
                      primaryTeam?.isPromoted
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:border-slate-300"
                    }`}
                    title={
                      primaryTeam?.isPromoted
                        ? "Newly promoted clubs do not have a prior Premier League season"
                        : "Same opponents faced last season (promoted clubs matched to relegated spots)"
                    }
                  >
                    <input
                      type="checkbox"
                      checked={showSameOpponents && !primaryTeam?.isPromoted}
                      disabled={Boolean(primaryTeam?.isPromoted)}
                      onChange={(e) => setShowSameOpponents(e.target.checked)}
                      className="h-3.5 w-3.5 cursor-pointer rounded accent-brand-green-day disabled:cursor-not-allowed disabled:opacity-50 dark:accent-brand-green"
                    />
                    <span>Same Opponents</span>
                  </label>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={handleResetMetrics}
                    className="cursor-pointer transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
                  >
                    Reset Defaults
                  </button>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    •
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectAllMetrics}
                    className="cursor-pointer transition-colors hover:text-slate-900 hover:underline dark:hover:text-white"
                  >
                    Select All
                  </button>
                </div>
              </div>

              <div className="pt-0.5">
                <TeamMetricChips
                  activeKeys={activeMetricKeys}
                  onToggleKey={handleToggleMetricKey}
                  isDark={isDark}
                />
              </div>
            </div>
          )}

          {/* Legend & Summary Sub-Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3 text-xs text-slate-600 dark:border-slate-800/80 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div className="flex items-center gap-2">
                <span className="inline-block h-0.5 w-5 rounded bg-slate-800 dark:bg-slate-100" />
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  This Season
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-5 border-t-2 border-dashed border-slate-500 dark:border-slate-400" />
                <span>Last Season</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block w-5 border-t-2 border-dotted border-slate-500 dark:border-slate-400" />
                <span>Same Opponents</span>
              </div>
              {singleActiveChip && (
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3.5 rounded-sm border"
                    style={{
                      backgroundColor: `${getAccessibleChipColor(singleActiveChip.key, singleActiveChip.color, isDark)}35`,
                      borderColor: getAccessibleChipColor(
                        singleActiveChip.key,
                        singleActiveChip.color,
                        isDark
                      ),
                    }}
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Per-Match {singleActiveChip.shortLabel} (Bars)
                  </span>
                </div>
              )}
              {viewMode === "team_metrics" && metricAxisConfig.hasMultiMetricRightAxis && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] dark:border-slate-800 dark:bg-brand-black/70">
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Left axis:
                  </span>
                  {metricAxisConfig.leftChips.map((c: MetricChipConfig) => (
                    <span
                      key={c.key}
                      className="font-bold"
                      style={{ color: getAccessibleChipColor(c.key, c.color, isDark) }}
                    >
                      {c.shortLabel}
                    </span>
                  ))}
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span className="font-semibold text-slate-600 dark:text-slate-400">
                    Right axis:
                  </span>
                  {metricAxisConfig.rightChips.map((c: MetricChipConfig) => (
                    <span
                      key={c.key}
                      className="font-bold"
                      style={{ color: getAccessibleChipColor(c.key, c.color, isDark) }}
                    >
                      {c.shortLabel}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {viewMode === "team_metrics" && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="font-bold text-slate-900 dark:text-white">
                  {primaryTeam?.name}
                </span>
                <span aria-hidden="true">•</span>
                <span>{completedTeamMetricsCount} completed matches</span>
                <span aria-hidden="true">•</span>
                <span>{activeMetricKeys.length} stats shown</span>
              </div>
            )}
          </div>

          {/* Main Chart Canvas */}
          {viewMode === "comparison" ? (
            showSideBySide ? (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {activeTeams.map((team, idx) => {
                  const clubColor = getAccessibleTeamColor(team.id, idx, isDark);
                  const latest = latestValueByTeamId.get(team.id);

                  return (
                    <div
                      key={team.id}
                      className="min-w-0 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-brand-black/60"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <GenericTeamCrest team={team} size={28} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: clubColor }}
                              />
                              <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                                {team.shortName || team.name}
                              </h3>
                              {team.isPromoted && (
                                <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                                  Promoted
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {latest && (
                          <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-900 shadow-sm dark:border-slate-700 dark:bg-brand-stadium dark:text-white">
                            {latest.value} {comparisonUnitSuffix}
                          </span>
                        )}
                      </div>

                      {renderComparisonChart(
                        [team],
                        `sbs-${team.id}`,
                        isExpanded ? "h-[460px] xl:h-[520px]" : "h-[330px] sm:h-[370px]"
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-brand-black/60">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {activeTeams.map((team, idx) => {
                      const clubColor =
                        comparisonColorByTeamId.get(team.id) ??
                        getAccessibleTeamColor(team.id, idx, isDark);
                      const latest = latestValueByTeamId.get(team.id);
                      return (
                        <div
                          key={team.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-sm dark:border-slate-700 dark:bg-brand-stadium"
                        >
                          <GenericTeamCrest team={team} size={22} />
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: clubColor }}
                          />
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {team.shortName || team.name}
                          </span>
                          {latest && (
                            <span className="font-mono text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                              {latest.value} {comparisonUnitSuffix}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {renderComparisonChart(
                  activeTeams,
                  "combined",
                  isExpanded ? "h-[500px] xl:h-[580px]" : "h-[370px] sm:h-[440px]"
                )}
              </div>
            )
          ) : (
            <div
              className={`relative w-full min-w-0 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3 sm:p-4 dark:border-slate-800 dark:bg-brand-black/60 ${
                isExpanded ? "h-[520px] xl:h-[600px]" : "h-[400px] sm:h-[480px]"
              }`}
            >
              {metricsLoading ? (
                <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-white/80 text-sm text-slate-600 dark:bg-brand-black/80 dark:text-slate-300">
                  <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 animate-ping rounded-full bg-brand-green-day dark:bg-brand-green" />
                    <span>Loading club match stats...</span>
                  </div>
                </div>
              ) : null}

              {activeMetricKeys.length === 0 ||
              (!showCurrentProgress &&
                (!showLastYearPace || primaryTeam?.isPromoted) &&
                (!showSameOpponents || primaryTeam?.isPromoted)) ? (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <p className="mb-1 text-base font-bold text-slate-700 dark:text-slate-200">
                    {activeMetricKeys.length === 0
                      ? "No stats selected"
                      : "No lines selected"}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {activeMetricKeys.length === 0
                      ? "Pick one or more stat chips above to draw the chart."
                      : "Tick at least one line option above (for example, This Season) to display curves."}
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    key={`metrics-chart-${isExpanded ? "exp" : "def"}-${bounceAnimKey}`}
                    data={visibleTeamMetricsChartData}
                    margin={{
                      top: 18,
                      right:
                        singleActiveChip || metricAxisConfig.hasMultiMetricRightAxis ? 52 : 24,
                      left: 10,
                      bottom: 24,
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.85} />
                    <XAxis
                      dataKey="gamesPlayed"
                      type="number"
                      domain={teamMetricsXDomain}
                      ticks={teamMetricsXTicks}
                      padding={{ left: 12, right: 16 }}
                      allowDecimals={false}
                      allowDataOverflow={true}
                      stroke={axisStroke}
                      tick={{ fill: axisTickColor, fontSize: 11, fontWeight: 600 }}
                      tickCount={
                        zoomMode === "rolling_8"
                          ? teamMetricsXTicks?.length ?? 8
                          : zoomMode === "season_to_date"
                          ? Math.min(12, teamMetricsXDomain[1])
                          : 10
                      }
                      label={{
                        value: "Matches Played",
                        position: "insideBottom",
                        offset: -14,
                        fill: axisTickColor,
                        style: { fontSize: 11, fontWeight: 600 },
                      }}
                    />

                    <YAxis
                      yAxisId="left"
                      type="number"
                      domain={metricAxisConfig.leftDomain}
                      allowDataOverflow={true}
                      stroke={metricAxisConfig.leftColor}
                      tick={{
                        fill: metricAxisConfig.leftColor,
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                      tickCount={zoomMode === "full_season" ? 8 : 6}
                      label={{
                        value: metricAxisConfig.leftLabel,
                        angle: -90,
                        position: "insideLeft",
                        fill: metricAxisConfig.leftColor,
                        style: { fontSize: 11, fontWeight: 700, textAnchor: "middle" },
                      }}
                    />

                    {singleActiveChip && (
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        type="number"
                        domain={singleMatchRightYDomain}
                        allowDataOverflow={true}
                        stroke={getAccessibleChipColor(
                          singleActiveChip.key,
                          singleActiveChip.color,
                          isDark
                        )}
                        tick={{
                          fill: getAccessibleChipColor(
                            singleActiveChip.key,
                            singleActiveChip.color,
                            isDark
                          ),
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                        tickCount={5}
                        label={{
                          value: `Per Match (${singleActiveChip.shortLabel})`,
                          angle: 90,
                          position: "insideRight",
                          fill: getAccessibleChipColor(
                            singleActiveChip.key,
                            singleActiveChip.color,
                            isDark
                          ),
                          style: { fontSize: 11, fontWeight: 700, textAnchor: "middle" },
                        }}
                      />
                    )}

                    {!singleActiveChip && metricAxisConfig.hasMultiMetricRightAxis && (
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        type="number"
                        domain={metricAxisConfig.rightDomain}
                        allowDataOverflow={true}
                        stroke={metricAxisConfig.rightColor}
                        tick={{
                          fill: metricAxisConfig.rightColor,
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                        tickCount={zoomMode === "full_season" ? 8 : 6}
                        label={{
                          value: metricAxisConfig.rightLabel,
                          angle: 90,
                          position: "insideRight",
                          fill: metricAxisConfig.rightColor,
                          style: { fontSize: 11, fontWeight: 700, textAnchor: "middle" },
                        }}
                      />
                    )}

                    <Tooltip
                      cursor={{ stroke: cursorStroke, strokeWidth: 1, strokeDasharray: "4 4" }}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const pointData = payload[0]?.payload as TeamMetricPoint | undefined;
                          return (
                            <div className="z-50 min-w-[240px] rounded-xl border border-slate-300/90 bg-white/95 p-3 text-slate-900 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-brand-stadium/95 dark:text-slate-100 dark:shadow-2xl">
                              <div className="mb-2 flex flex-col gap-0.5 border-b border-slate-200 pb-2 dark:border-slate-700">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                  Matchday {label}
                                </p>
                                {pointData?.score_display && (
                                  <p className="text-xs font-semibold text-brand-green-day dark:text-brand-green">
                                    This Season: {pointData.score_display}
                                  </p>
                                )}
                                {showLastYearPace && pointData?.baseline_score_display && (
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                    Last Season GW {label}: {pointData.baseline_score_display}
                                  </p>
                                )}
                                {showSameOpponents && pointData?.same_opp_score_display && (
                                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                    Same Opponent: {pointData.same_opp_score_display}
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-col gap-1.5">
                                {payload
                                  .filter(
                                    (entry) => entry.value !== null && entry.value !== undefined
                                  )
                                  .map((entry, index) => {
                                    const rawKey = String(entry.dataKey || "");
                                    const baseKey = rawKey.replace(
                                      /(_baseline|_same_opp)$/,
                                      ""
                                    ) as TeamMetricKey;
                                    const chip =
                                      TEAM_METRIC_CHIPS.find((c) => c.key === baseKey) ||
                                      TEAM_METRIC_CHIPS.find((c) => c.matchKey === rawKey);
                                    const formattedVal = chip?.isFloat
                                      ? Number(entry.value).toFixed(2)
                                      : entry.value;
                                    const unit = chip?.unit ? ` ${chip.unit}` : "";
                                    const axisSide =
                                      metricAxisConfig.hasMultiMetricRightAxis && chip
                                        ? metricAxisConfig.axisByKey[chip.key] === "right"
                                          ? " (R)"
                                          : " (L)"
                                        : "";
                                    const dotColor = chip
                                      ? getAccessibleChipColor(chip.key, chip.color, isDark)
                                      : String(entry.color || "");

                                    return (
                                      <div
                                        key={`metric-${index}`}
                                        className="flex items-center justify-between gap-4 text-xs"
                                      >
                                        <div className="flex items-center gap-2">
                                          <span
                                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                                            style={{ backgroundColor: dotColor }}
                                          />
                                          <span className="font-medium text-slate-700 dark:text-slate-300">
                                            {entry.name}
                                            {axisSide}:
                                          </span>
                                        </div>
                                        <span className="font-mono font-bold text-slate-950 dark:text-white">
                                          {formattedVal}
                                          {unit}
                                        </span>
                                      </div>
                                    );
                                  })}
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />

                    {singleActiveChip && (
                      <Bar
                        yAxisId="right"
                        dataKey={singleActiveChip.matchKey}
                        name={`Matchday ${singleActiveChip.shortLabel}`}
                        fill={getAccessibleChipColor(
                          singleActiveChip.key,
                          singleActiveChip.color,
                          isDark
                        )}
                        fillOpacity={isDark ? 0.25 : 0.2}
                        stroke={getAccessibleChipColor(
                          singleActiveChip.key,
                          singleActiveChip.color,
                          isDark
                        )}
                        strokeOpacity={0.5}
                        strokeWidth={1}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={22}
                        isAnimationActive={true}
                        animationDuration={1200}
                      />
                    )}

                    {TEAM_METRIC_CHIPS.filter((chip) => activeMetricKeys.includes(chip.key)).map(
                      (chip) => {
                        const axisId: AxisSide = metricAxisConfig.axisByKey[chip.key] || "left";
                        const chipColor = getAccessibleChipColor(chip.key, chip.color, isDark);
                        const maxVisibleGW =
                          zoomMode === "rolling_8"
                            ? teamMetricsRollingEndGW
                            : teamMetricsXDomain[1];
                        const seriesDurationMs = getSeriesAnimDurationMs(
                          visibleTeamMetricsChartData,
                          chip.key,
                          maxVisibleGW
                        );

                        return (
                          <React.Fragment key={chip.key}>
                            {showCurrentProgress && (
                              <Line
                                yAxisId={axisId}
                                type="monotone"
                                dataKey={chip.key}
                                name={`${chip.label} (This Season)`}
                                stroke={chipColor}
                                strokeWidth={2.5}
                                strokeDasharray="0"
                                isAnimationActive={!skipAnimForExpand}
                                animationDuration={seriesDurationMs}
                                animationEasing="linear"
                                dot={
                                  skipAnimForExpand
                                    ? (dotProps: { cx?: number; cy?: number; index?: number; value?: unknown }) => {
                                        if (
                                          typeof dotProps.cx !== "number" ||
                                          typeof dotProps.cy !== "number" ||
                                          dotProps.value === null ||
                                          dotProps.value === undefined
                                        ) {
                                          return <g key={`empty-m-static-${chip.key}-${dotProps.index}`} />;
                                        }
                                        return (
                                          <g
                                            key={`m-static-${chip.key}-${dotProps.index}`}
                                            transform={`translate(${dotProps.cx}, ${dotProps.cy})`}
                                          >
                                            <ClassicFootballGraphic r={5.4} seriesColor={chipColor} isDark={isDark} />
                                          </g>
                                        );
                                      }
                                    : (dotProps) =>
                                        renderFootballNode(
                                          dotProps,
                                          `metric-${chip.key}`,
                                          chipColor,
                                          maxVisibleGW,
                                          visibleTeamMetricsChartData,
                                          chip.key,
                                          seriesDurationMs
                                        )
                                }
                                activeDot={(dotProps: { cx?: number; cy?: number }) => {
                                  if (
                                    typeof dotProps.cx !== "number" ||
                                    typeof dotProps.cy !== "number"
                                  ) {
                                    return <g />;
                                  }
                                  return (
                                    <g transform={`translate(${dotProps.cx}, ${dotProps.cy})`}>
                                      <ClassicFootballGraphic
                                        r={7.2}
                                        seriesColor={chipColor}
                                        isDark={isDark}
                                        isActive={true}
                                      />
                                    </g>
                                  );
                                }}
                                connectNulls={false}
                              />
                            )}
                            {showLastYearPace && !primaryTeam?.isPromoted && (
                              <Line
                                yAxisId={axisId}
                                type="monotone"
                                dataKey={`${chip.key}_baseline`}
                                name={`${chip.label} (Last Season)`}
                                stroke={chipColor}
                                strokeWidth={1.6}
                                strokeDasharray="5 5"
                                strokeOpacity={0.78}
                                dot={{ r: 2, fill: chipColor }}
                                connectNulls={false}
                              />
                            )}
                            {showSameOpponents && !primaryTeam?.isPromoted && (
                              <Line
                                yAxisId={axisId}
                                type="monotone"
                                dataKey={`${chip.key}_same_opp`}
                                name={`${chip.label} (Same Opponents)`}
                                stroke={chipColor}
                                strokeWidth={1.6}
                                strokeDasharray="2 3"
                                strokeOpacity={0.68}
                                dot={{ r: 2, fill: chipColor }}
                                connectNulls={false}
                              />
                            )}
                          </React.Fragment>
                        );
                      }
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default TrajectoryChart;
