"""Entry point:  python run.py   ->  http://localhost:8080"""
from product_management import create_app
from product_management.config import Config

app = create_app(Config())

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=app.config["SERVER_PORT"], debug=False)
