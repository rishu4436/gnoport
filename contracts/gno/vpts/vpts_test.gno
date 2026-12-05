package vpts

import "testing"

func TestRegisteredSupply(cur realm, t *testing.T) {
	if GetSymbol() != "VPTS" || GetDecimals() != 6 {
		t.Fatal("metadata mismatch")
	}
	if TotalSupply() != 10_000_000 {
		t.Fatalf("supply %d", TotalSupply())
	}
	if BalanceOf(owner) != 10_000_000 {
		t.Fatal("owner did not receive the initial supply")
	}
	testing.SetOriginCaller(owner)
	Mint(cross(cur), owner, 1)
	if TotalSupply() != 10_000_001 {
		t.Fatal("mint did not increase supply")
	}
}
