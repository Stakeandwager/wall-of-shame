import { getPool, closePool } from "../backend/src/db";
import { purgeDemonstrationData, verifyNoDemonstrationData } from "../backend/src/demonstration";

async function main() {
  const db = getPool();
  const removed = await purgeDemonstrationData(
    db,
    process.env.USER ? `script:${process.env.USER}` : "script",
  );
  console.log("Removed demonstration rows:", removed);
  const { clean, counts } = await verifyNoDemonstrationData(db);
  if (!clean) throw new Error(`Demonstration data remains: ${JSON.stringify(counts)}`);
  console.log("Verified: no demonstration records remain.");
}
main()
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(closePool);
