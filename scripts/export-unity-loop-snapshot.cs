// Execute this method body with Unity MCP execute_code. Read-only Unity assets;
// writes only the resolved source snapshot in the playable workspace.
var numbers = new int[] { 1, 2, 3, 10, 5, 6, 7, 8, 12, 13, 15, 20, 9, 11 };
var result = new System.Collections.Generic.List<object>();
foreach (var number in numbers) {
    var prefabPath = "Assets/BusJam/Game/Bundleables/Prefabs/ConveyorBelts/ConveyorBelt" + number + ".prefab";
    var root = UnityEditor.AssetDatabase.LoadAssetAtPath<UnityEngine.GameObject>(prefabPath);
    UnityEngine.SpriteRenderer art = null;
    foreach (var candidate in root.GetComponentsInChildren<UnityEngine.SpriteRenderer>(true)) {
        if (candidate.sprite == null || candidate.name.Contains("Mask")) continue;
        var asset = UnityEditor.AssetDatabase.GetAssetPath(candidate.sprite);
        if (System.Text.RegularExpressions.Regex.IsMatch(asset, @"/Loop_\d+\.png$")) { art = candidate; break; }
    }
    if (art == null) throw new System.Exception("Missing road sprite: " + prefabPath);
    var roles = new System.Collections.Generic.List<object>();
    foreach (var component in root.GetComponentsInChildren<UnityEngine.MonoBehaviour>(true)) {
        if (component == null) continue;
        var serialized = new UnityEditor.SerializedObject(component);
        var conveyor = serialized.FindProperty("conveyorSpline");
        var reference = conveyor ?? serialized.FindProperty("queueSpline");
        if (reference == null) continue;
        var spline = (Dreamteck.Splines.SplineComputer)reference.objectReferenceValue;
        var points = new System.Collections.Generic.List<float[]>();
        foreach (var point in spline.GetPoints()) {
            var local = art.transform.InverseTransformPoint(point.position);
            var bounds = art.sprite.bounds;
            points.Add(new float[] { (local.x - bounds.min.x) / bounds.size.x, (local.y - bounds.min.y) / bounds.size.y });
        }
        roles.Add(new {
            kind = conveyor != null ? "conveyor" : "queue",
            index = conveyor != null ? -1 : serialized.FindProperty("conveyorBeltIndex").intValue,
            capacity = serialized.FindProperty("capacity").intValue,
            exitStart = conveyor != null ? serialized.FindProperty("exitStartPercent").floatValue : 0,
            exitEnd = conveyor != null ? serialized.FindProperty("exitEndPercent").floatValue : 0,
            splineType = spline.type.ToString(),
            points = points
        });
    }
    result.Add(new { sourcePrefab = prefabPath, textureFile = System.IO.Path.GetFileName(UnityEditor.AssetDatabase.GetAssetPath(art.sprite)), roles = roles });
}
var output = "D:/WorkPlace/Playable/BusLoopPlayable_2.0/artifacts/unity-loop-snapshot.json";
System.IO.File.WriteAllText(output, Newtonsoft.Json.JsonConvert.SerializeObject(result, Newtonsoft.Json.Formatting.Indented));
return new { output = output, count = result.Count };
