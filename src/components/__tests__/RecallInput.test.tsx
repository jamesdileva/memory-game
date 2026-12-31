import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RecallInput } from "../RecallInput";
import { gridEntries } from "./fixtures";

describe("RecallInput (text mode)", () => {
  it("splits typed tokens, pads to wordCount, and submits on Enter", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <RecallInput
        wordCount={3}
        inputStyle="prefix"
        gridWords={null}
        onSubmit={onSubmit}
      />,
    );

    const input = screen.getByTestId("recall-text-input");
    expect(screen.getByTestId("recall-submit")).toBeDisabled();

    await user.type(input, "pen bur");
    expect(screen.getByTestId("recall-token-count")).toHaveTextContent(
      "2 / 3 entered",
    );
    expect(screen.getByTestId("recall-submit")).toBeEnabled();

    await user.type(input, "{Enter}");
    expect(onSubmit).toHaveBeenCalledWith(["pen", "bur", null]);
  });

  it("ignores extra whitespace between tokens", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <RecallInput
        wordCount={2}
        inputStyle="full_type"
        gridWords={null}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByTestId("recall-text-input"), "pen   burrito ");
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledWith(["pen", "burrito"]);
  });

  it("falls back to text mode for the voice input style", () => {
    render(
      <RecallInput
        wordCount={3}
        inputStyle="voice"
        gridWords={null}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByTestId("recall-text")).toBeInTheDocument();
    expect(
      screen.getByText(/voice is coming soon/i),
    ).toBeInTheDocument();
  });
});

describe("RecallInput (tap grid mode)", () => {
  const words = ["alpha", "bravo", "charlie", "delta", "echo"];
  const gridWords = gridEntries(words);

  it("selects tiles by click and shows selection order", async () => {
    const user = userEvent.setup();
    render(
      <RecallInput
        wordCount={3}
        inputStyle="tap_grid"
        gridWords={gridWords}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByTestId("recall-grid")).toBeInTheDocument();
    await user.click(screen.getByTestId("tile-0"));
    await user.click(screen.getByTestId("tile-1"));

    expect(screen.getByTestId("tile-0")).toHaveAttribute(
      "data-selected",
      "true",
    );
    expect(screen.getByTestId("tile-order-0")).toHaveTextContent("1");
    expect(screen.getByTestId("tile-order-1")).toHaveTextContent("2");
    expect(screen.getByTestId("grid-selection")).toHaveTextContent(
      "alpha → bravo",
    );
    expect(screen.getByTestId("grid-selection")).toHaveTextContent("(2 / 3)");
  });

  it("submits selected words on Enter and removes the last on Backspace", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <RecallInput
        wordCount={3}
        inputStyle="tap_grid"
        gridWords={gridWords}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByTestId("tile-0"));
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.getByTestId("grid-selection")).toHaveTextContent("(3 / 3)");

    fireEvent.keyDown(window, { key: "Backspace" });
    expect(screen.getByTestId("grid-selection")).toHaveTextContent("(2 / 3)");
    expect(screen.getByTestId("grid-selection")).not.toHaveTextContent(
      "charlie",
    );

    fireEvent.keyDown(window, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith(["alpha", "bravo", null]);
  });

  it("caps the selection at wordCount", async () => {
    const user = userEvent.setup();
    render(
      <RecallInput
        wordCount={2}
        inputStyle="tap_grid"
        gridWords={gridWords}
        onSubmit={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("tile-0"));
    await user.click(screen.getByTestId("tile-1"));
    await user.click(screen.getByTestId("tile-2"));
    expect(screen.getByTestId("grid-selection")).toHaveTextContent("(2 / 2)");
    expect(screen.getByTestId("tile-2")).toHaveAttribute(
      "data-selected",
      "false",
    );
  });

  it("deselects a clicked tile again", async () => {
    const user = userEvent.setup();
    render(
      <RecallInput
        wordCount={3}
        inputStyle="tap_grid"
        gridWords={gridWords}
        onSubmit={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("tile-1"));
    await user.click(screen.getByTestId("tile-1"));
    expect(screen.getByTestId("grid-selection")).toHaveTextContent(
      "nothing selected",
    );
  });
});