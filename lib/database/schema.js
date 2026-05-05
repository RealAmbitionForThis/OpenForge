/**
 * Database schema for URL shortener service.
 * Defines the structure for storing shortened URLs and their metadata.
 */

const schema = {
  /**
   * Short URL table schema.
   * Stores the mapping between short URLs and original URLs,
   * along with click tracking and expiration information.
   */
  short_url: {
    name: 'short_url',
    columns: {
      id: {
        type: 'INTEGER',
        primary_key: true,
        auto_increment: true,
        comment: 'Unique identifier for the short URL record'
      },
      short_url: {
        type: 'VARCHAR(255)',
        not_null: true,
        unique: true,
        comment: 'The shortened URL identifier (e.g., abc123)'
      },
      original_url: {
        type: 'TEXT',
        not_null: true,
        comment: 'The original long URL that was shortened'
      },
      click_count: {
        type: 'INTEGER',
        default: 0,
        not_null: true,
        comment: 'Number of times this short URL has been accessed'
      },
      created_at: {
        type: 'TIMESTAMP',
        default: 'CURRENT_TIMESTAMP',
        not_null: true,
        comment: 'Timestamp when the short URL was created'
      },
      expires_at: {
        type: 'TIMESTAMP',
        nullable: true,
        comment: 'Timestamp when the short URL will expire (NULL = no expiration)'
      }
    },
    indexes: [
      {
        name: 'idx_short_url',
        columns: ['short_url'],
        unique: true,
        comment: 'Unique index on short_url for fast lookups'
      }
    ]
  }
};

module.exports = schema;
