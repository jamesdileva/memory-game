import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAccuracyByInputStyle,
  getLifetimeStats,
  getSlotAccuracy,
} from "../../db/repository";
import { StatsDashboard } from "../StatsDashboard";

vi.mock("../../db/repository", () => ({
  getSlotAccuracy: vi.fn(),
  getAccuracyByInputStyle: vi.fn(),
  getLifetimeStats: vi.fn(),
}));

const mockedSlotAccuracy = vi.mocked(getSlotAccuracy);
const mockedByStyle = vi.mocked(getAccuracyByInputStyle);
const mockedLifetime = vi.mocked(getLifetimeStats);

describe("StatsDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedSlotAccuracy.mockResolvedValue({
      front: { correct: 4, total: 5 },
      middle: { correct: 1, total: 5 },
      tail: { correct: 2, total: 5 },
    });
    mockedByStyle.mockResolvedValue({ prefix: { correct: 8, total: 10 } });
    mockedLifetime.mockResolvedValue({
      totalRounds: 12,
      cleanSweeps: 3,
      accuracy: 0.75,
      highestLevel: 5,
    });
  });

  it("shows a loading state, then the full dashboard", async () => {
    const onBack = vi.fn();
    render(<StatsDashboard onBack={onBack} />);

    expect(screen.getByTestId("stats-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("stats-heatmap")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("stats-heatmap")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("stats-loading")).not.toBeInTheDocument();
  });

  it("renders per-slot accuracy percentages from the repository", async () => {
    render(<StatsDashboard onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("heatmap-front")).toBeInTheDocument();
    });

    const front = screen.getByTestId("heatmap-front");
    expect(front).toHaveAttribute("data-correct", "4");
    expect(front).toHaveAttribute("data-total", "5");
    expect(front).toHaveAttribute("data-percent", "80%");
    expect(front).toHaveTextContent("80%");

    expect(screen.getByTestId("heatmap-middle")).toHaveTextContent("20%");
    expect(screen.getByTestId("heatmap-tail")).toHaveTextContent("40%");
  });

  it("shows 'no data yet' for empty slots", async () => {
    mockedSlotAccuracy.mockResolvedValue({
      front: { correct: 0, total: 0 },
      middle: { correct: 0, total: 0 },
      tail: { correct: 0, total: 0 },
    });
    render(<StatsDashboard onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("heatmap-front")).toBeInTheDocument();
    });
    expect(screen.getByTestId("heatmap-front")).toHaveTextContent(
      "no data yet",
    );
    expect(screen.getByTestId("heatmap-front")).toHaveAttribute(
      "data-percent",
      "",
    );
  });

  it("renders input-style comparison and lifetime stats", async () => {
    render(<StatsDashboard onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("stats-lifetime")).toBeInTheDocument();
    });

    expect(screen.getByTestId("stats-style-prefix")).toHaveTextContent("80%");
    expect(screen.queryByTestId("stats-no-styles")).not.toBeInTheDocument();

    expect(screen.getByTestId("stat-rounds")).toHaveTextContent("12");
    expect(screen.getByTestId("stat-sweeps")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-accuracy")).toHaveTextContent("75%");
    expect(screen.getByTestId("stat-level")).toHaveTextContent("5");
  });

  it("shows a hint when no input styles have been played", async () => {
    mockedByStyle.mockResolvedValue({});
    render(<StatsDashboard onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("stats-no-styles")).toBeInTheDocument();
    });
  });

  it("shows an error state when the repository fails", async () => {
    mockedSlotAccuracy.mockRejectedValueOnce(new Error("db down"));
    render(<StatsDashboard onBack={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("stats-error")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("stats-loading")).not.toBeInTheDocument();
    expect(screen.queryByTestId("stats-heatmap")).not.toBeInTheDocument();
  });

  it("calls onBack from the back button", async () => {
    const onBack = vi.fn();
    render(<StatsDashboard onBack={onBack} />);

    await act(async () => {});
    fireEvent.click(screen.getByTestId("stats-back"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});