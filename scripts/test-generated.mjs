import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateGrc20 } from "@velport/token-generator";

const owner = "g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54";
for (const mintable of [false, true]) {
  const packageName = mintable ? "mintable" : "fixed";
  const target = join(process.argv[2], packageName);
  mkdirSync(target);
  const token = generateGrc20({
    packageName, name: "Widget token", symbol: "WGT", decimals: 6, description: "",
    initialSupply: "1000000", maxSupply: mintable ? "5000000" : "1000000",
    mintable, burnable: true, renounceMint: !mintable, owner, mintAuthority: owner, recipient: owner,
  });
  for (const file of token.files) writeFileSync(join(target, file.name), file.body);
  writeFileSync(join(target, "generated_test.gno"), `package ${packageName}

import (
  "testing"
  "gno.land/r/nt/grc20reg/v0"
)

func TestGeneratedToken(cur realm, t *testing.T) {
  if TotalSupply() != 1000000 || BalanceOf(owner) != 1000000 || GetDecimals() != 6 {
    t.Fatal("initial token state")
  }
  if grc20reg.Get("${token.packagePath}.WGT") == nil {
    t.Fatal("missing GRC20 registry entry")
  }
}
`);
}
