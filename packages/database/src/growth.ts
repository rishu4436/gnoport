export interface Member {
  address: string;
  code: string;
  inviter: string | null;
}

export interface RewardReceipt {
  address: string;
  hash: string;
  at: string;
}

export interface Visit {
  widget: string;
  placement: string;
  visit: string;
}

export interface CampaignRow extends Visit {
  opened?: string;
  quoted?: boolean;
  reviewed?: boolean;
  submitted?: boolean;
  buyer?: string;
  token?: string;
  amount?: string;
  decimals?: number;
}
