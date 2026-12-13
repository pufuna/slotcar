using UnrealBuildTool;

public class SlotLabTarget : TargetRules
{
    public SlotLabTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("SlotLab");
    }
}
