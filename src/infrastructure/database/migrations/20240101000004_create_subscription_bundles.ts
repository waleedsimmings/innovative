import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('subscription_bundles', (table) => {
    table.uuid('id').primary();
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.enum('tier', ['basic', 'pro', 'enterprise']).notNullable();
    table.enum('billing_cycle', ['monthly', 'yearly']).notNullable();
    table.integer('max_messages').notNullable();
    table.integer('messages_used').notNullable().defaultTo(0);
    table.decimal('price', 10, 2).notNullable();
    table.date('start_date').notNullable();
    table.date('end_date').notNullable();
    table.date('renewal_date').nullable();
    table.boolean('auto_renew').notNullable().defaultTo(false);
    table.enum('status', ['active', 'inactive', 'cancelled']).notNullable().defaultTo('active');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

    table.index('user_id');
    table.index('status');
    table.index(['user_id', 'status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('subscription_bundles');
}
