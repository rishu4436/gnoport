package portreceipts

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

func TestRecordOnce(cur realm, t *testing.T) {
	testing.SetOriginCaller(address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"))
	Record(cross(cur), "ref-harbor", "ABCDEF0123456789", "swap")
	rendered := Render("ref-harbor")
	if rendered == "Receipt not found.\n" {
		t.Fatal("receipt render missing")
	}
}

func TestDuplicateReceipt(cur realm, t *testing.T) {
	testing.SetOriginCaller(address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"))
	Record(cross(cur), "ref-once", "ABCDEF0123456789", "swap")
	expectAbort(t, cur, "already recorded", func(cur realm) {
		Record(cur, "ref-once", "FFFFFFFFFFFFFFFF", "swap")
	})
}

func TestEmptyReceipt(cur realm, t *testing.T) {
	testing.SetOriginCaller(address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"))
	expectAbort(t, cur, "required", func(cur realm) {
		Record(cur, "", "ABCDEF0123456789", "swap")
	})
}