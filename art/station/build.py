"""build.py MODULE [ASSET...]: models, bakes and exports station assets."""
import importlib, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
module = importlib.import_module(sys.argv[1])
for name in sys.argv[2:] or module.ASSETS:
    module.ASSETS[name]()
