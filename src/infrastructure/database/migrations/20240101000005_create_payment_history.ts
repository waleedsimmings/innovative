import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('payment_history', (table) => {
    table.uuid('id').primary();
    table
      .uuid('subscription_id')
      .notNullable()
      .references('id')
      .inTable('subscription_bundles')
      .onDelete('CASCADE');
    table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.decimal('amount', 10, 2).notNullable();
    table.enum('status', ['success', 'failed']).notNullable();
    table.text('failure_reason').nullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());

    table.index('subscription_id');
    table.index('user_id');
    table.index('created_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('payment_history');
}
