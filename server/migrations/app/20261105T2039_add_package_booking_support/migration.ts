#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b1099f120e8e50ddda7e6d4638ea884997a5a6fd29a663967d39f7378440c448/contract';
import startContract from '../../snapshots/b1099f120e8e50ddda7e6d4638ea884997a5a6fd29a663967d39f7378440c448/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract';
import endContract from '../../snapshots/ce4b1a4086ab1dbf01953c829a8d2715a60b5fa7a32f76a162cf9d31898442e4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'booking',
        column: col('packageId', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'booking',
        column: col('packageNameSnapshot', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'booking',
        column: col('packageServicesSnapshot', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dropNotNull({ schema: 'public', table: 'booking', column: 'serviceId' }),
      this.createIndex({
        schema: 'public',
        table: 'booking',
        index: 'booking_packageId_idx_51f866f4',
        columns: ['packageId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'booking',
        foreignKey: {
          name: 'booking_packageId_fkey',
          columns: ['packageId'],
          references: { schema: 'public', table: 'package', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
