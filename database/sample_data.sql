-- Optional demo data. StockStatus follows the rule: >10 IN_STOCK, 1-10 LOW_STOCK, 0 OUT_OF_STOCK.
USE product_management_db;

INSERT INTO Products (ProductName, Category, Description, Price, Quantity, StockStatus) VALUES
('Wireless Ergonomic Mouse', 'Electronics', 'Bluetooth mouse with silent clicks', 1499.00, 48, 'IN_STOCK'),
('Mechanical Keyboard',      'Electronics', 'Tenkeyless, hot-swappable switches', 4599.00, 8,  'LOW_STOCK'),
('27-inch 4K Monitor',       'Electronics', 'IPS panel, USB-C power delivery',   28999.00, 0,  'OUT_OF_STOCK'),
('Oak Writing Desk',         'Furniture',   'Solid oak, cable management tray',  15999.50, 12, 'IN_STOCK'),
('Ergonomic Office Chair',   'Furniture',   'Adjustable lumbar support',          9999.00, 3,  'LOW_STOCK'),
('A4 Premium Notebook',      'Stationery',  '200 pages, dotted',                   349.00, 150,'IN_STOCK'),
('Fountain Pen',             'Stationery',  'Stainless steel nib',                1299.00, 10, 'LOW_STOCK');
