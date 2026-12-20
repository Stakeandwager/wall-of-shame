import { getPool, closePool } from "../backend/src/db";
import { verifyNoDemonstrationData } from "../backend/src/demonstration";

verifyNoDemonstrationData(getPool())
  .then(({ clean, counts }) => {
    console.log(JSON.stringify(counts, null, 2));
    if (!clean) {
      console.error("FAIL: demonstration records are present.");
      process.exitCode = 1;
    } else {
      console.log("PASS: no demonstration records.");
    }
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(closePool);
