import { useState, useCallback } from "react";
import { Address, scValToNative } from "@stellar/stellar-sdk";
import { buildContractCall, submitSorobanTransaction, getSorobanServer } from "../lib/soroban.js";

const MAX_ESCROW_DURATION_SECONDS = 30 * 86400;

/**
 * This is a hook to manage Soroban Escrow contract interactions:
 * create, fund, release, refund, and fetch escrow details.
 *
 * @param {string} contractId - Deployed Escrow contract address (C...)
 * @param {object} wallet - Wallet instance with { publicKey, signTransaction }
 */
export function useEscrowContract(contractId, wallet) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const { publicKey, signTransaction } = wallet || {};

  const executeContractMethod = useCallback(
    async (method, rawArgs) => {
      if (!contractId) throw new Error("Contract ID is required.");
      if (!publicKey || !signTransaction) throw new Error("Wallet must be connected to execute escrow contracts.");

      setLoading(true);
      setError(null);

      try {
        const preparedTx = await buildContractCall({
          contractId,
          method,
          args: rawArgs,
          sourcePublicKey: publicKey,
        });

        const signedXdr = await signTransaction(preparedTx.toXDR());
        const result = await submitSorobanTransaction(signedXdr);
        setLastResult(result);
        return result;
      } catch (err) {
        const msg = err.message || `Failed to execute ${method}`;
        setError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [contractId, publicKey, signTransaction]
  );

  const createEscrow = useCallback(
    async ({ payee, assetContractId, amount, releaseAfterSeconds }) => {
      try {
        if (!publicKey) {
          throw new Error("Wallet must be connected to execute escrow contracts.");
        }

        let payerAddr;
        try {
          payerAddr = Address.fromString(publicKey);
        } catch {
          throw new Error("Invalid payer address.");
        }

        let payeeAddr;
        try {
          payeeAddr = Address.fromString(payee);
        } catch {
          throw new Error("Invalid payee address.");
        }

        if (payerAddr.toString() === payeeAddr.toString()) {
          throw new Error("Payer and payee addresses must be different.");
        }

        let assetAddr;
        try {
          assetAddr = Address.fromString(assetContractId);
        } catch {
          throw new Error("Invalid asset contract ID.");
        }

        const numericAmount = Number(amount);
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
          throw new Error("Escrow amount must be greater than 0.");
        }

        const amountBigInt = BigInt(Math.floor(numericAmount * 10_000_000));
        if (amountBigInt <= 0n) {
          throw new Error("Escrow amount must be greater than 0.");
        }

        const durationSeconds = Number(releaseAfterSeconds);
        if (
          !Number.isFinite(durationSeconds) ||
          durationSeconds <= 0 ||
          durationSeconds > MAX_ESCROW_DURATION_SECONDS
        ) {
          throw new Error(
            `Release duration must be between 1 and ${MAX_ESCROW_DURATION_SECONDS} seconds (30 days).`
          );
        }

        const releaseTimestamp = BigInt(
          Math.floor(Date.now() / 1000) + Math.floor(durationSeconds)
        );

        return await executeContractMethod("create", [
          payerAddr,
          payeeAddr,
          assetAddr,
          amountBigInt,
          releaseTimestamp,
        ]);
      } catch (err) {
        setError(err.message || "Failed to create escrow");
        throw err;
      }
    },
    [publicKey, executeContractMethod]
  );

  const fundEscrow = useCallback(
    async (escrowId) => {
      return executeContractMethod("fund", [Number(escrowId)]);
    },
    [executeContractMethod]
  );

  const releaseEscrow = useCallback(
    async (escrowId) => {
      return executeContractMethod("release", [Number(escrowId)]);
    },
    [executeContractMethod]
  );

  const refundEscrow = useCallback(
    async (escrowId) => {
      return executeContractMethod("refund", [Number(escrowId)]);
    },
    [executeContractMethod]
  );

  const fetchEscrow = useCallback(
    async (escrowId) => {
      if (!contractId) return null;
      try {
        const sorobanServer = getSorobanServer();
        // Read contract storage / simulation call for 'get'
        const preparedTx = await buildContractCall({
          contractId,
          method: "get",
          args: [Number(escrowId)],
          sourcePublicKey: publicKey || "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", // fallback public key for read simulation
        });
        const sim = await sorobanServer.simulateTransaction(preparedTx);
        if (sim.result?.retval) {
          return scValToNative(sim.result.retval);
        }
        return null;
      } catch (err) {
        console.error("Failed to fetch escrow details:", err);
        return null;
      }
    },
    [contractId, publicKey]
  );

  return {
    loading,
    error,
    lastResult,
    createEscrow,
    fundEscrow,
    releaseEscrow,
    refundEscrow,
    fetchEscrow,
  };
}
