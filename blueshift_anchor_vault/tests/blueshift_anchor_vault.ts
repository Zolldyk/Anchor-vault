import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { BlueshiftAnchorVault } from "../target/types/blueshift_anchor_vault";
import { PublicKey, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import { assert } from "chai";

describe("blueshift_anchor_vault", () => {
  // Configure the client to use the local cluster.
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.BlueshiftAnchorVault as Program<BlueshiftAnchorVault>;
  const signer = provider.wallet as anchor.Wallet;

  function getVaultPda(signerKey: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("vault"), signerKey.toBuffer()],
      program.programId
    );
  }

  it("Deposits SOL into the vault", async () => {
    const [vault] = getVaultPda(signer.publicKey);
    const depositAmount = new anchor.BN(LAMPORTS_PER_SOL); // 1 SOL

    const vaultBalanceBefore = await provider.connection.getBalance(vault);

    const tx = await program.methods
      .deposit(depositAmount)
      .accounts({
        signer: signer.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("Deposit tx:", tx);

    const vaultBalanceAfter = await provider.connection.getBalance(vault);
    assert.equal(
      vaultBalanceAfter - vaultBalanceBefore,
      depositAmount.toNumber(),
      "Vault should have received the deposited amount"
    );
  });

  it("Withdraws SOL from the vault", async () => {
    const [vault] = getVaultPda(signer.publicKey);

    const signerBalanceBefore = await provider.connection.getBalance(signer.publicKey);
    const vaultBalance = await provider.connection.getBalance(vault);

    assert.isAbove(vaultBalance, 0, "Vault should have lamports to withdraw");

    const tx = await program.methods
      .withdraw()
      .accounts({
        signer: signer.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log("Withdraw tx:", tx);

    const vaultBalanceAfter = await provider.connection.getBalance(vault);
    assert.equal(vaultBalanceAfter, 0, "Vault should be empty after withdrawal");

    const signerBalanceAfter = await provider.connection.getBalance(signer.publicKey);
    assert.isAbove(signerBalanceAfter, signerBalanceBefore, "Signer should have received lamports");
  });

  it("Fails to deposit when vault already has lamports", async () => {
    const [vault] = getVaultPda(signer.publicKey);

    // First deposit
    const depositAmount = new anchor.BN(LAMPORTS_PER_SOL);
    await program.methods
      .deposit(depositAmount)
      .accounts({
        signer: signer.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Second deposit should fail
    try {
      await program.methods
        .deposit(depositAmount)
        .accounts({
          signer: signer.publicKey,
          vault,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
      assert.fail("Should have thrown VaultAlreadyExists error");
    } catch (err: any) {
      assert.include(err.message, "VaultAlreadyExists");
    }

    // Cleanup: withdraw
    await program.methods
      .withdraw()
      .accounts({
        signer: signer.publicKey,
        vault,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
  });
});
