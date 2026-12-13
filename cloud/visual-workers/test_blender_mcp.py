import json
import unittest
from blender_mcp_server import respond, TOOLS

class MCPProtocolTests(unittest.TestCase):
    def test_initialize(self):
        result=respond({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}})
        self.assertEqual(result["result"]["serverInfo"]["name"],"kuro-blender-mcp")
    def test_tool_catalog_is_allowlisted(self):
        names={tool["name"] for tool in TOOLS}
        self.assertEqual(names,{"blender_health","create_scene_from_recipe","import_vrm","retarget_mixamo_fbx"})
        self.assertNotIn("run_shell",names)
    def test_unknown_method(self):
        result=respond({"jsonrpc":"2.0","id":2,"method":"unknown"})
        self.assertEqual(result["error"]["code"],-32601)

if __name__ == "__main__":
    unittest.main()
