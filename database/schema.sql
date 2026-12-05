-- Optional: the application creates this automatically (spring.jpa.hibernate.ddl-auto=update).
-- Run this file in MySQL Workbench if you prefer to create the schema manually.
CREATE DATABASE IF NOT EXISTS product_management_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE product_management_db;

CREATE TABLE IF NOT EXISTS Products (
  ProductID    INT            NOT NULL AUTO_INCREMENT,
  ProductName  VARCHAR(100)   NOT NULL,
  Category     VARCHAR(100)   NOT NULL,
  Description  VARCHAR(500)   NULL,
  Price        DECIMAL(10,2)  NOT NULL,
  Quantity     INT            NOT NULL,
  StockStatus  VARCHAR(20)    NOT NULL,
  CreatedAt    TIMESTAMP      NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ProductID),
  CONSTRAINT uq_product_name_category UNIQUE (ProductName, Category)
) ENGINE=InnoDB;
