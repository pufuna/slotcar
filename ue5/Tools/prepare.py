"""Run by UnrealEditor-Cmd. Author ordinary cooked UE assets without a DCC import step."""
import json
from pathlib import Path
import unreal as ue

ROOT = Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
DEST = "/Game/Generated"
assets = ue.EditorAssetLibrary
tools = ue.AssetToolsHelpers.get_asset_tools()
graph = ue.MaterialEditingLibrary
pin = ue.MaterialProperty


def import_png(key):
    task = ue.AssetImportTask()
    for name,value in {
        "filename": str(ROOT / "Art" / (key+".png")), "destination_path": DEST,
        "automated": True, "replace_existing": True, "save": True
    }.items():
        task.set_editor_property(name, value)
    tools.import_asset_tasks([task])
    image = assets.load_asset(DEST+"/"+key)
    if not isinstance(image, ue.Texture2D):
        raise RuntimeError("Failed to import "+key)
    image.set_editor_property("srgb", True)
    image.set_editor_property("address_x", ue.TextureAddress.TA_WRAP)
    image.set_editor_property("address_y", ue.TextureAddress.TA_WRAP)
    assets.save_loaded_asset(image, False)
    return image


def material(key, spec, images):
    name = "M_"+key
    path = DEST+"/"+name
    if assets.does_asset_exist(path):
        mat = assets.load_asset(path)
        graph.delete_all_material_expressions(mat)
    else:
        mat = tools.create_asset(name, DEST, ue.Material, ue.MaterialFactoryNew())
    if not mat:
        raise RuntimeError("Failed to create "+name)
    glass = key == "Glass"
    masked = spec.get("mask", False) and not glass
    blend = ue.BlendMode.BLEND_TRANSLUCENT if glass else (
        ue.BlendMode.BLEND_MASKED if masked else ue.BlendMode.BLEND_OPAQUE)
    mat.set_editor_property("blend_mode", blend)
    mat.set_editor_property("two_sided", not glass)
    if glass:
        mat.set_editor_property("translucency_lighting_mode",
                                ue.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)

    def node(cls,x,y):
        return graph.create_material_expression(mat,cls,x,y)

    def number(v,y):
        value = node(ue.MaterialExpressionConstant,-390,y)
        value.set_editor_property("r",float(v))
        return value

    def link(src,channel,dst,socket):
        if not graph.connect_material_expressions(src,channel,dst,socket):
            raise RuntimeError(name+" failed connection "+channel+" -> "+socket)

    def output(expr,prop,channel=""):
        if not graph.connect_material_property(expr,channel,prop):
            raise RuntimeError(name+" failed property "+str(prop))

    surface = node(ue.MaterialExpressionVertexColor,-910,-150)
    if "image" in spec:
        sample = node(ue.MaterialExpressionTextureSample,-910,100)
        sample.set_editor_property("texture",images[spec["image"]])
        if glass:
            inverse = node(ue.MaterialExpressionOneMinus,-585,150)
            link(sample,"A",inverse,"")
            tint = node(ue.MaterialExpressionMultiply,-265,150)
            tint.set_editor_property("const_b",.24)
            link(inverse,"",tint,"A")
            output(tint,pin.MP_OPACITY)
        else:
            paint = node(ue.MaterialExpressionMultiply,-510,-190)
            link(surface,"",paint,"A")
            link(sample,"RGB",paint,"B")
            surface = paint
            if masked:
                output(sample,pin.MP_OPACITY_MASK,"A")
    output(surface,pin.MP_BASE_COLOR)
    if key=="Lamp" or spec.get("emissive"):
        light = node(ue.MaterialExpressionMultiply,-190,-420)
        light.set_editor_property("const_b",220. if key=="Lamp" else 45.)
        link(surface,"",light,"A")
        output(light,pin.MP_EMISSIVE_COLOR)
    roughness = {"Metal":.31,"Body":.21,"Paint":.28,"Glass":.12,
                 "Matte":.81,"T_Club0":.48,"T_Club9":.42}.get(key,.53)
    output(number(roughness,430),pin.MP_ROUGHNESS)
    if key in ("Metal","Body","Paint"):
        output(number(.64 if key=="Metal" else .075,520),pin.MP_METALLIC)
    graph.recompile_material(mat)
    if not assets.save_loaded_asset(mat,False):
        raise RuntimeError("Failed to save "+name)


def prepare():
    if not assets.does_directory_exist(DEST):
        assets.make_directory(DEST)
    recipes = json.loads((ROOT/"Art/materials.json").read_text(encoding="utf-8"))
    images = {k:import_png(k) for k in sorted({v["image"] for v in recipes.values()})}
    for key in ["Lamp","Metal","Paint","Matte","Satin"]:
        recipes[key]={}
    for name,spec in recipes.items():
        material(name,spec,images)
    marker = ROOT/"Saved/SlotLab.ready"
    marker.parent.mkdir(exist_ok=True)
    marker.write_text("0.1.0",encoding="ascii")
    ue.log("SLOTLAB_ASSETS_READY")


if __name__ == "__main__":
    prepare()
