package sampletoken

import (
	"strings"
	"testing"

	"gno.land/p/nt/ufmt/v0"
)

func expectAbort(t *testing.T, rlm realm, part string, fn func(realm)) {
	t.Helper()
	revived := revive(func() { fn(cross(rlm)) })
	if revived == nil {
		t.Fatalf("expected an abort containing %s", part)
	}
	got := ufmt.Sprintf("%v", revived)
	if !strings.Contains(got, part) {
		t.Fatalf("abort %q does not contain %q", got, part)
	}
}

func TestMetadataAndSupply(cur realm, t *testing.T) {
	if GetSymbol() != "VPTS" || GetDecimals() != 6 {
		t.Fatal("metadata mismatch")
	}
	before := TotalSupply()
	testing.SetOriginCaller(owner)
	Mint(cross(cur), owner, 10)
	if TotalSupply() != before+10 {
		t.Fatalf("supply %d did not increase by 10 from %d", TotalSupply(), before)
	}
	if BalanceOf(owner) < 10 {
		t.Fatal("owner balance did not include the mint")
	}
}

func TestUnauthorizedMint(cur realm, t *testing.T) {
	stranger := address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae")
	testing.SetOriginCaller(stranger)
	expectAbort(t, cur, "unauthorized", func(cur realm) {
		Mint(cur, stranger, 1)
	})
}

func TestInvalidTransfer(cur realm, t *testing.T) {
	testing.SetOriginCaller(owner)
	expectAbort(t, cur, "invalid amount", func(cur realm) {
		Transfer(cur, address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae"), -1)
	})
}

func TestExcessTransfer(cur realm, t *testing.T) {
	testing.SetOriginCaller(owner)
	expectAbort(t, cur, "insufficient balance", func(cur realm) {
		Transfer(cur, address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae"), 1_000_000_000)
	})
}

func TestSupplyCap(cur realm, t *testing.T) {
	testing.SetOriginCaller(owner)
	expectAbort(t, cur, "supply cap", func(cur realm) {
		Mint(cur, owner, maxSupply)
	})
}

func TestSupplyOverflow(cur realm, t *testing.T) {
	testing.SetOriginCaller(owner)
	expectAbort(t, cur, "supply overflow", func(cur realm) {
		Mint(cur, owner, 9223372036854775807)
	})
}