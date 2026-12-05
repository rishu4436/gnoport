package distribution

import "testing"

func TestDuplicateClaim(t *testing.T) {
	beneficiary := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	item := &Allocation{Beneficiary: beneficiary, Amount: 10, Claimed: false}
	amount, err := MarkClaimed(item, beneficiary)
	if err != nil || amount != 10 {
		t.Fatalf("first claim: %d %v", amount, err)
	}
	_, err = MarkClaimed(item, beneficiary)
	if err == nil {
		t.Fatal("expected duplicate claim to fail")
	}
	other := address("g1ffzxha57dh0qgv9ma5v393ur0zexfvp6lsjpae")
	fresh := &Allocation{Beneficiary: beneficiary, Amount: 10, Claimed: false}
	_, err = MarkClaimed(fresh, other)
	if err == nil {
		t.Fatal("expected a different caller to fail")
	}
	_, err = MarkClaimed(nil, beneficiary)
	if err == nil {
		t.Fatal("expected a missing allocation to fail")
	}
	negative := &Allocation{Beneficiary: beneficiary, Amount: -1, Claimed: false}
	_, err = MarkClaimed(negative, beneficiary)
	if err == nil {
		t.Fatal("expected a negative allocation to fail")
	}
}
