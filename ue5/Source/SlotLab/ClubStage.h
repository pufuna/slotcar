#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "ClubStage.generated.h"

class ACameraActor;
class USoundWaveProcedural;
class UAudioComponent;
struct FClubState;

UCLASS()
class AClubStage : public AActor
{
    GENERATED_BODY()
public:
    AClubStage();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    TSharedPtr<FClubState> State;
private:
    UPROPERTY() TObjectPtr<ACameraActor> Lens;
    UPROPERTY() TObjectPtr<USoundWaveProcedural> Wave;
    UPROPERTY() TObjectPtr<UAudioComponent> Speaker;
    void UpdateView(float Seconds);
    void UpdateAudio();
};

UCLASS()
class AClubHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};

UCLASS()
class AClubMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AClubMode();
    virtual void StartPlay() override;
    UPROPERTY() TObjectPtr<AClubStage> Stage;
};
