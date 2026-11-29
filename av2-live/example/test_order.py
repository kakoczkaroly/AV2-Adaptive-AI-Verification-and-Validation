import json
import os
from pathlib import Path
import unittest

from build import order

class ExistingSuite(unittest.TestCase):
    def test_total(self):
        data = json.loads(Path(os.environ["AV2_TEST_ARTIFACT"]).read_bytes()) if "AV2_TEST_ARTIFACT" in os.environ else order()
        self.assertEqual(data["order"]["totalHuf"], 8970)

if __name__ == "__main__":
    unittest.main()
