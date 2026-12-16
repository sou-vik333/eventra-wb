#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/672a96d6d1e2f70b6327334879fe834eda41d4ab9052b7fbd4f90eb7b264a4ee/contract';
import endContract from '../../snapshots/672a96d6d1e2f70b6327334879fe834eda41d4ab9052b7fbd4f90eb7b264a4ee/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract';
import startContract from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropIndex({
        schema: 'public',
        table: 'transaction',
        index: 'transaction_gatewayId_idx_46db4610',
      }),
      this.addUnique({
        schema: 'public',
        table: 'transaction',
        constraint: 'transaction_gatewayId_key',
        columns: ['gatewayId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
