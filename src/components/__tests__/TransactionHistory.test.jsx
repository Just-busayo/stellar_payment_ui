import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, waitFor } from "@testing-library/react";
import { TransactionHistory } from "../TransactionHistory.jsx";
import * as horizon from "../../lib/horizon.js";

const TEST_PUBKEY = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

function createHorizonMock(records = []) {
  const limitMock = vi.fn();
  const callMock = vi.fn().mockResolvedValue({ records });
  const builder = {
    forAccount: vi.fn(),
    order: vi.fn(),
    limit: limitMock,
    cursor: vi.fn(),
    call: callMock,
  };
  builder.forAccount.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  limitMock.mockReturnValue(builder);
  builder.cursor.mockReturnValue(builder);

  vi.spyOn(horizon, "getServer").mockReturnValue({
    payments: () => builder,
  });

  return { limitMock, callMock };
}

describe("TransactionHistory limit clamping", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("falls back to 10 when limit is 0", async () => {
    const { limitMock } = createHorizonMock();

    render(<TransactionHistory publicKey={TEST_PUBKEY} limit={0} />);
    await waitFor(() => expect(limitMock).toHaveBeenCalledWith(10));
  });

  it("falls back to 10 when limit is empty", async () => {
    const { limitMock } = createHorizonMock();

    render(<TransactionHistory publicKey={TEST_PUBKEY} limit="" />);
    await waitFor(() => expect(limitMock).toHaveBeenCalledWith(10));
  });

  it("clamps negative limit values to 1", async () => {
    const { limitMock } = createHorizonMock();

    render(<TransactionHistory publicKey={TEST_PUBKEY} limit={-5} />);
    await waitFor(() => expect(limitMock).toHaveBeenCalledWith(1));
  });

  it("clamps limit values above 200 to 200", async () => {
    const { limitMock } = createHorizonMock();

    render(<TransactionHistory publicKey={TEST_PUBKEY} limit={500} />);
    await waitFor(() => expect(limitMock).toHaveBeenCalledWith(200));
  });

  it("passes valid limits within 1..200 unchanged", async () => {
    const { limitMock } = createHorizonMock();

    render(<TransactionHistory publicKey={TEST_PUBKEY} limit={25} />);
    await waitFor(() => expect(limitMock).toHaveBeenCalledWith(25));
  });
});
