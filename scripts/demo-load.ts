import { getPool, closePool } from "../backend/src/db";
import { loadDemonstration } from "../backend/src/demonstration";

loadDemonstration(getPool())
  .then((d) =>
    console.log(`Demonstration incident loaded: ${d.wosId} (DEMONSTRATION DATA — fictional)`),
  )
  .catch((err) => {
    console.error(err.message ?? err);
    process.exitCode = 1;
  })
  .finally(closePool);
