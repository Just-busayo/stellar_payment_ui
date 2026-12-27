import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { Keypair } from "@stellar/stellar-sdk";
import { useEscrowContract } from "../useEscrowContract.js";
import * as soroban from "../../lib/soroban.js";

vi.mock("../../lib/soroban.js", () => ({
  buildContractCall: vi.fn(),
  submitSorobanTransaction: vi.fn(),
  getSorobanServer: vi.fn(),
}));

const CONTRACT_ID = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const ASSET_CONTRACT_ID = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const PAYER = Keypair.random().publicKey();
const PAYEE = Keypair.random().publicKey();

describe("useEscrowContract createEscrow validation", () => {
  const wallet = {
    publicKey: PAYER,
    signTransaction: vi.fn(async (xdr) => xdr),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects amount <= 0 before calling buildContractCall", async () => {
    const { result } = renderHook(() => useEscrowContract(CONTRACT_ID, wallet));

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: ASSET_CONTRACT_ID,
          amount: 0,
          releaseAfterSeconds: 3600,
        })
      ).rejects.toThrow(/amount must be greater than 0/i);
    });

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: ASSET_CONTRACT_ID,
          amount: -10,
          releaseAfterSeconds: 3600,
        })
      ).rejects.toThrow(/amount must be greater than 0/i);
    });

    expect(soroban.buildContractCall).not.toHaveBeenCalled();
  });

  it("rejects zero, negative, or > 30 day releaseAfterSeconds before calling buildContractCall", async () => {
    const { result } = renderHook(() => useEscrowContract(CONTRACT_ID, wallet));

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: ASSET_CONTRACT_ID,
          amount: 10,
          releaseAfterSeconds: 0,
        })
      ).rejects.toThrow(/release duration/i);
    });

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: ASSET_CONTRACT_ID,
          amount: 10,
          releaseAfterSeconds: -60,
        })
      ).rejects.toThrow(/release duration/i);
    });

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: ASSET_CONTRACT_ID,
          amount: 10,
          releaseAfterSeconds: 30 * 86400 + 1,
        })
      ).rejects.toThrow(/release duration/i);
    });

    expect(soroban.buildContractCall).not.toHaveBeenCalled();
  });

  it("rejects self-escrow when payer equals payee", async () => {
    const { result } = renderHook(() => useEscrowContract(CONTRACT_ID, wallet));

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYER,
          assetContractId: ASSET_CONTRACT_ID,
          amount: 10,
          releaseAfterSeconds: 3600,
        })
      ).rejects.toThrow(/payer and payee addresses must be different/i);
    });

    expect(soroban.buildContractCall).not.toHaveBeenCalled();
  });

  it("rejects invalid payee or assetContractId before calling buildContractCall", async () => {
    const { result } = renderHook(() => useEscrowContract(CONTRACT_ID, wallet));

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: "INVALID_ADDRESS",
          assetContractId: ASSET_CONTRACT_ID,
          amount: 10,
          releaseAfterSeconds: 3600,
        })
      ).rejects.toThrow(/invalid payee address/i);
    });

    await act(async () => {
      await expect(
        result.current.createEscrow({
          payee: PAYEE,
          assetContractId: "INVALID_CONTRACT",
          amount: 10,
          releaseAfterSeconds: 3600,
        })
      ).rejects.toThrow(/invalid asset contract id/i);
    });

    expect(soroban.buildContractCall).not.toHaveBeenCalled();
  });

  it("calls buildContractCall and submits when inputs are valid", async () => {
    soroban.buildContractCall.mockResolvedValue({ toXDR: () => "UNSIGNED_XDR" });
    soroban.submitSorobanTransaction.mockResolvedValue({
      hash: "txhash123",
      status: "SUCCESS",
      returnValue: 0,
    });

    const { result } = renderHook(() => useEscrowContract(CONTRACT_ID, wallet));

    let res;
    await act(async () => {
      res = await result.current.createEscrow({
        payee: PAYEE,
        assetContractId: ASSET_CONTRACT_ID,
        amount: 25,
        releaseAfterSeconds: 3600,
      });
    });

    expect(soroban.buildContractCall).toHaveBeenCalledTimes(1);
    expect(soroban.buildContractCall).toHaveBeenCalledWith(
      expect.objectContaining({
        contractId: CONTRACT_ID,
        method: "create",
        sourcePublicKey: PAYER,
      })
    );
    expect(res).toEqual({
      hash: "txhash123",
      status: "SUCCESS",
      returnValue: 0,
    });
  });
});
