#include "ClubStage.h"
#include "ClubSim.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/RectLightComponent.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "Serialization/MemoryReader.h"
#include "Sound/SoundWaveProcedural.h"

namespace SlotLabDetail {
using FClubMesh = UProceduralMeshComponent;
constexpr int Lanes=8;
const FColor LaneColors[Lanes] = {
    FColor(229,42,48),FColor(250,250,247),FColor(27,175,124),FColor(255,130,18),
    FColor(35,130,223),FColor(255,211,34),FColor(157,59,181),FColor(73,78,87)
};
FVector Position(const UfaSim::Body& B){return FVector(100*B.x,100*B.y,100*B.h+.034);}
FRotator Attitude(const UfaSim::Body& B){
    return FRotator(FMath::RadiansToDegrees(B.pitch),FMath::RadiansToDegrees(B.yaw),0);
}
template<class T>
T* Component(AActor* Owner,USceneComponent* Parent){
    T* Part=NewObject<T>(Owner);
    Owner->AddInstanceComponent(Part);
    Part->SetMobility(EComponentMobility::Movable);
    Part->SetupAttachment(Parent);
    Part->RegisterComponent();
    return Part;
}

struct FSectionData {
    FString Group;
    UMaterialInterface* Material=nullptr;
    TArray<FVector> P,N;
    TArray<FVector2D> UV;
    TArray<FColor> Colors;
    TArray<int32> Index;
};

// Stage was exported as little-endian cm, Z up. Only local cooked files are read.
bool ReadStage(TArray<FSectionData>& Sections){
    TArray<uint8> Bytes;
    if(!FFileHelper::LoadFileToArray(Bytes,*(FPaths::ProjectContentDir()/TEXT("Stage/Club.bin"))))return false;
    FMemoryReader Data(Bytes);
    uint32 Magic=0,Count=0;
    Data<<Magic<<Count;
    if(Magic!=0x31414655 || Count==0 || Count>128)return false;
    for(uint32 Section=0;Section<Count;++Section){
        int32 Size=0,Verts=0,Indices=0;
        Data<<Size;
        if(Size<=0||Size>=64)return false;
        ANSICHAR Text[64]={};
        Data.Serialize(Text,Size);Data<<Verts<<Indices;
        if(Data.IsError()||Verts<=0||Verts>500000||Indices<=0||Indices>3000000||Indices%3!=0||
           Data.TotalSize()-Data.Tell()<28LL*Verts+4LL*Indices)return false;
        FSectionData& S=Sections.AddDefaulted_GetRef();
        FString Id;
        if(!FString(UTF8_TO_TCHAR(Text)).Split(TEXT(":"),&S.Group,&Id))return false;
        const FString Asset=FString::Printf(TEXT("/Game/Generated/M_%s.M_%s"),*Id,*Id);
        S.Material=LoadObject<UMaterialInterface>(nullptr,*Asset);
        if(!S.Material){UE_LOG(LogTemp,Error,TEXT("Missing %s. Run Play.cmd to prepare assets."),*Asset);return false;}
        S.P.Reserve(Verts);S.N.Reserve(Verts);S.Colors.Reserve(Verts);S.UV.Reserve(Verts);
        for(int32 I=0;I<Verts;++I){
            float X=0,Y=0,Z=0,U=0,V=0;
            uint8 C[8];
            Data<<X<<Y<<Z<<U<<V;Data.Serialize(C,8);
            S.P.Emplace(X,Y,Z);S.UV.Emplace(U,V);
            S.N.Add(FVector(C[0]-127.5,C[1]-127.5,C[2]-127.5).GetSafeNormal());
            S.Colors.Emplace(C[4],C[5],C[6],255);
        }
        S.Index.SetNumUninitialized(Indices);
        Data.Serialize(S.Index.GetData(),sizeof(int32)*Indices);
        for(int32 I:S.Index)if(I<0||I>=Verts)return false;
    }
    return !Data.IsError()&&Data.AtEnd();
}
FClubMesh* MakeMesh(AActor* Owner,USceneComponent* Parent,const TArray<FSectionData>& Sections,const TCHAR* Group){
    FClubMesh* M=Component<FClubMesh>(Owner,Parent);
    M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    M->SetCanEverAffectNavigation(false);
    int32 Slot=0;
    for(const FSectionData& S:Sections){
        if(S.Group!=Group)continue;
        M->CreateMeshSection(Slot,S.P,S.Index,S.N,S.UV,S.Colors,TArray<FProcMeshTangent>(),false);
        M->SetMaterial(Slot++,S.Material);
    }
    return M;
}
}

using namespace SlotLabDetail;

struct FClubState {
    UfaSim::Circuit Track;
    UfaSim::Run Car[Lanes];
    FClubMesh* Body[Lanes]={};
    FClubMesh* Axle[Lanes]={};
    FClubMesh* Ceiling=nullptr;
    int32 Selected=4, View=0;
    bool Ready=false, Paused=true, Demo=false, Grid=false, Snap=true, Muted=false, WaitRelease=false;
    float Throttle=0, Response=.5f, Brake=.55f, Fps=0;
    double Remainder=0,Phase=0,Gain=0,Frequency=0;
    int Bench=0;
    float Elapsed=0;
    TArray<float> FrameTimes;
    FString Report;
    void BeginPass(int Which){
        Bench=Which;Elapsed=0;FrameTimes.Reset();
        Grid=Which==8;Selected=4;View=0;Demo=true;Paused=false;
        Reset();
    }
    void Measure(float Seconds){
        if(!Bench||Paused||Seconds<=0)return;
        Elapsed+=Seconds;
        if(Elapsed<=3)return;
        FrameTimes.Add(Seconds);
        if(Elapsed<15)return;
        FrameTimes.Sort();
        double Duration=0;
        for(float Frame:FrameTimes)Duration+=Frame;
        const int N=FrameTimes.Num();
        const double P99=FrameTimes[FMath::CeilToInt(N*.99f)-1]*1000;
        Report+=FString::Printf(TEXT("%d×  %.1f FPS  /  p99 %.1f ms    "),Bench,N/Duration,P99);
        if(Bench==1){BeginPass(8);return;}
        Bench=0;
        UE_LOG(LogTemp,Display,TEXT("SlotLab benchmark: %s"),*Report);
        FFileHelper::SaveStringToFile(Report,*(FPaths::ProjectSavedDir()/TEXT("SlotLab-Benchmark.txt")),
                                      FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        Grid=false;Demo=false;Paused=true;WaitRelease=true;
        Reset();
    }
    void Reset(){
        Remainder=0;Snap=true;
        for(int I=0;I<Lanes;++I){
            Car[I]=UfaSim::Run{};
            Car[I].path=&Track.lanes[I];
        }
    }
};

AClubMode::AClubMode(){
    DefaultPawnClass=nullptr;
    HUDClass=AClubHUD::StaticClass();
}
void AClubMode::StartPlay(){
    Super::StartPlay();
    Stage=GetWorld()->SpawnActor<AClubStage>();
}
AClubStage::AClubStage(){
    PrimaryActorTick.bCanEverTick=true;
    PrimaryActorTick.TickGroup=TG_PrePhysics;
    SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Stage")));
}
void AClubStage::BeginPlay(){
    Super::BeginPlay();
    State=MakeShared<FClubState>();
    FClubState& S=*State;
    auto* PC=GetWorld()->GetFirstPlayerController();
    TArray<FSectionData> Sections;
    TArray<uint8> Trace;
    if(!PC || !FFileHelper::LoadFileToArray(Trace,*(FPaths::ProjectContentDir()/TEXT("Stage/Track.bin"))) ||
       !S.Track.load(Trace.GetData(),Trace.Num()) || !ReadStage(Sections)){
        UE_LOG(LogTemp,Error,TEXT("SlotLab stage unavailable. See Saved/Logs and rerun Play.cmd."));
        return;
    }
    MakeMesh(this,GetRootComponent(),Sections,TEXT("Hall"));
    S.Ceiling=MakeMesh(this,GetRootComponent(),Sections,TEXT("Ceiling"));
    S.Ceiling->SetCastShadow(false);
    for(int I=0;I<Lanes;++I){
        S.Body[I]=MakeMesh(this,GetRootComponent(),Sections,TEXT("Car"));
        S.Axle[I]=MakeMesh(this,S.Body[I],Sections,TEXT("Axle"));
        S.Axle[I]->SetRelativeLocation(FVector(-5.1,0,.865));
    }
    // Soft boxes over the two rows of benches. Only the key lights cast shadows.
    for(int X=-1;X<=1;X++)for(int Y:{-1,1}){
        auto* Light=Component<URectLightComponent>(this,GetRootComponent());
        Light->SetWorldLocationAndRotation(FVector(X*414,Y*178,263),FRotator(-90,0,0));
        Light->SetSourceWidth(172);Light->SetSourceHeight(88);
        Light->SetIntensityUnits(ELightUnits::Lumens);
        Light->SetIntensity(7200);Light->SetAttenuationRadius(730);
        Light->SetLightColor(Y<0?FLinearColor(.87f,.95f,1):FLinearColor(1,.928f,.83f));
        Light->SetCastShadows(Y>0);
    }
    Lens=GetWorld()->SpawnActor<ACameraActor>();
    auto* Camera=Lens->GetCameraComponent();
    Camera->bConstrainAspectRatio=false;
    auto& Post=Camera->PostProcessSettings;
    Post.bOverride_AutoExposureMinBrightness=Post.bOverride_AutoExposureMaxBrightness=true;
    Post.AutoExposureMinBrightness=Post.AutoExposureMaxBrightness=5.7f;
    Post.bOverride_MotionBlurAmount=true;Post.MotionBlurAmount=0;
    Post.bOverride_BloomIntensity=true;Post.BloomIntensity=.16f;
    PC->SetInputMode(FInputModeGameOnly());
    PC->bShowMouseCursor=false;
    S.Reset();S.Ready=true;
    UpdateView(0);
    PC->SetViewTarget(Lens);
    Wave=NewObject<USoundWaveProcedural>(this);
    Wave->SetSampleRate(48000);
    Wave->NumChannels=1;Wave->Duration=INDEFINITELY_LOOPING_DURATION;
    Wave->bLooping=false;
    Speaker=UGameplayStatics::SpawnSound2D(this,Wave,.65f,1,0,nullptr,false,false);
}
void AClubStage::EndPlay(const EEndPlayReason::Type Reason){
    if(Speaker)Speaker->Stop();
    Super::EndPlay(Reason);
}

void AClubStage::Tick(float Seconds){
    Super::Tick(Seconds);
    if(!State||!State->Ready)return;
    FClubState& S=*State;
    auto* PC=GetWorld()->GetFirstPlayerController();
    if(!PC)return;
    const auto Pressed=[PC](FKey Key){return PC->WasInputKeyJustPressed(Key);};
    if(Pressed(EKeys::B)){
        S.Report.Reset();
        if(S.Bench){S.Bench=0;S.Grid=S.Demo=false;S.Paused=S.WaitRelease=true;S.Reset();}
        else S.BeginPass(1);
    }
    if(!S.Bench){
        const FKey Numbers[]={EKeys::One,EKeys::Two,EKeys::Three,EKeys::Four,EKeys::Five,EKeys::Six,EKeys::Seven,EKeys::Eight};
        for(int I=0;I<Lanes;++I)if(Pressed(Numbers[I])&&S.Selected!=I){
            S.Selected=I;
            if(!S.Grid){S.Reset();S.Paused=true;S.WaitRelease=true;}
            S.Snap=true;
        }
        if(Pressed(EKeys::C)||Pressed(EKeys::Gamepad_FaceButton_Top)){S.View=(S.View+1)%3;S.Snap=true;}
        if(Pressed(EKeys::D)){S.Demo=!S.Demo;S.Paused=false;S.Reset();}
        if(Pressed(EKeys::G)){S.Grid=!S.Grid;S.Demo=S.Grid;S.Paused=!S.Grid;S.Reset();}

        if(Pressed(EKeys::R)||Pressed(EKeys::Gamepad_FaceButton_Left)){S.Reset();S.WaitRelease=true;S.Paused=true;}
    }
    if(Pressed(EKeys::M))S.Muted=!S.Muted;
    if(Pressed(EKeys::P)||Pressed(EKeys::Gamepad_Special_Right)){
        S.Paused=!S.Paused;S.WaitRelease=S.Paused;
    }
    S.Response=FMath::Clamp(S.Response+.05f*(int(Pressed(EKeys::E))-int(Pressed(EKeys::Q))),0.f,1.f);
    S.Brake=FMath::Clamp(S.Brake+.05f*(int(Pressed(EKeys::X))-int(Pressed(EKeys::Z))),0.f,1.f);
    float Raw=FMath::Clamp(PC->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis),0.f,1.f);
    Raw=FMath::Max(0.f,(Raw-.035f)/.965f);
    if(PC->IsInputKeyDown(EKeys::SpaceBar)||PC->IsInputKeyDown(EKeys::LeftMouseButton))Raw=1;
    else if(PC->IsInputKeyDown(EKeys::LeftShift))Raw=.45f;
    if(Raw==0)S.WaitRelease=false;
    if(Raw>0&&!S.WaitRelease&&!S.Demo)S.Paused=false;
    if(FSlateApplication::IsInitialized()&&!FSlateApplication::Get().IsActive()){
        S.Paused=true;S.WaitRelease=true;
    }
    S.Measure(Seconds);
    if(!S.Paused){
        S.Remainder+=FMath::Min(Seconds,.15f);
        while(S.Remainder>=UfaSim::Dt){
            for(int I=0;I<Lanes;++I){
                if(I==S.Selected&&!S.Demo)S.Car[I].tick(Raw,S.Response,S.Brake);
                else if(S.Grid||I==S.Selected)S.Car[I].automatic();
            }
            S.Remainder-=UfaSim::Dt;
        }
    }
    S.Throttle=S.Paused?0:float(S.Car[S.Selected].pedal);
    if(Seconds>0)S.Fps=FMath::Lerp(S.Fps,1.f/Seconds,FMath::Min(Seconds*3,1.f));
    UpdateView(Seconds);
    UpdateAudio();
}
void AClubStage::UpdateView(float Seconds){
    auto& S=*State;
    for(int I=0;I<Lanes;++I){
        const bool Show=S.Grid||I==S.Selected;
        if(S.Body[I]->IsVisible()!=Show)S.Body[I]->SetVisibility(Show,true);
        if(!Show)continue;
        const auto B=S.Car[I].location();
        S.Body[I]->SetWorldLocationAndRotation(Position(B),Attitude(B));
        S.Axle[I]->SetRelativeRotation(FRotator(-FMath::RadiansToDegrees(std::fmod(S.Car[I].wheel/.00865,2*UE_DOUBLE_PI)),0,0));
    }
    const auto B=S.Car[S.Selected].location();
    const FVector Focus=Position(B)+FVector(0,0,1.3);
    const FVector Eye((S.Selected-3.5)*51,323,102);
    FVector Location;
    FRotator Rotation;
    float Fov;
    const bool Top=S.View==0;
    if(S.Ceiling->IsVisible()==Top)S.Ceiling->SetVisibility(!Top,true);
    int32 W=0,H=0;GetWorld()->GetFirstPlayerController()->GetViewportSize(W,H);
    const double Aspect=H>0?double(W)/H:1.7778;
    if(Top){
        Fov=64;
        Location=FVector(0,0,FMath::Max(650.,Aspect*344.)/std::tan(32*UE_DOUBLE_PI/180));
        Rotation=FRotator(-90,-90,0);
    }else if(S.View==1){
        Location=Eye;
        Rotation=(Focus-Eye).Rotation();
        Fov=float(std::clamp(7600./FVector::Dist(Eye,Focus),23.,72.));
    }else{
        // Macro inspection from the side. The track still moves under the model.
        Location=Focus+Attitude(B).RotateVector(FVector(22,32,14));
        Rotation=(Focus-Location).Rotation(); Fov=36;
    }
    if(S.View==1&&!S.Snap){
        const float T=1-FMath::Exp(-28*Seconds);
        Rotation=FQuat::Slerp(Lens->GetActorQuat(),Rotation.Quaternion(),T).Rotator();
        Fov=FMath::Lerp(Lens->GetCameraComponent()->FieldOfView,Fov,T);
    }
    Lens->SetActorLocationAndRotation(Location,Rotation);
    Lens->GetCameraComponent()->SetFieldOfView(Fov);
    S.Snap=false;
}
void AClubStage::UpdateAudio(){
    if(!Wave||!Speaker)return;
    auto& S=*State;
    const auto& R=S.Car[S.Selected];
    const int32 Count=FMath::Clamp(3072-Wave->GetAvailableAudioByteCount()/2,0,3072);
    if(!Count)return;
    const double Level=S.Paused||S.Muted?0.:std::min(1.,R.wheelSpeed/2.5)*(.24+.76*R.pedal);
    const double Hz=std::max(24.,R.wheelSpeed*35/(9*2*UE_DOUBLE_PI*.00865));
    TArray<int16> Samples;Samples.Reserve(Count);
    for(int32 I=0;I<Count;++I){
        S.Frequency+=(Hz-S.Frequency)*.003;
        S.Gain+=(Level-S.Gain)*.008;
        S.Phase=std::fmod(S.Phase+S.Frequency*2*UE_DOUBLE_PI/48000,2*UE_DOUBLE_PI);
        const double P=S.Phase;
        Samples.Add(static_cast<int16>(S.Gain*(3400*std::sin(P)+1850*std::sin(3*P)+830*std::sin(9*P))));
    }
    Wave->QueueAudio(reinterpret_cast<const uint8*>(Samples.GetData()),Count*sizeof(int16));
}

void AClubHUD::DrawHUD(){
    Super::DrawHUD();
    const auto* Mode=GetWorld()->GetAuthGameMode<AClubMode>();
    if(!Canvas||!Mode||!Mode->Stage||!Mode->Stage->State)return;
    const auto& S=*Mode->Stage->State;
    const float W=Canvas->SizeX,H=Canvas->SizeY;
    const float K=FMath::Clamp(W/1350.f,.65f,2.f);
    const FLinearColor White(.96f,.97f,1),Dim(.58f,.67f,.8f),Red(1,.095f,.04f),Panel(.006f,.009f,.017f,.94f);
    auto Text=[&](const FString& Str,float X,float Y,FLinearColor Color,float Scale=1.f){
        DrawText(Str,Color,X*K,Y*K,GEngine->GetMediumFont(),K*Scale,false);
    };
    if(!S.Ready){Text(TEXT("Stage missing  /  Run Play.cmd to prepare the UE assets"),26,30,Red,1.2f);return;}
    const auto& R=S.Car[S.Selected];
    const auto Lane=FLinearColor::FromSRGBColor(LaneColors[S.Selected]);
    const float Bottom=H/K-66;
    DrawRect(Panel,0,0,W,46*K);
    Text(TEXT("///  SLOT LAB"),18,11,Red,1.21f);Text(TEXT("УФА   /   СЮТ      •      PRODUCTION 24"),187,14,White);
    Text(S.Grid?TEXT("8 МОДЕЛЕЙ"):TEXT("1 МОДЕЛЬ"),620,14,Dim);
    Text(S.View==0?TEXT("ВСЯ ТРАССА"):S.View==1?TEXT("ПИЛОТ"):TEXT("КРУПНЫЙ ПЛАН"),810,14,Dim);
    Text(FString::Printf(TEXT("%.0f FPS"),S.Fps),W/K-102,14,White);
    DrawRect(Panel,0,Bottom*K,W,66*K);
    DrawRect(Lane,15*K,(Bottom+9)*K,46*K,45*K);
    Text(FString::FromInt(S.Selected+1),31,Bottom+16,S.Selected==1||S.Selected==5?Panel:White,1.4f);
    Text(FString::Printf(TEXT("КРУГ   %d"),R.laps+1),80,Bottom+11,White);
    Text(R.last>0?FString::Printf(TEXT("ПОСЛ.   %.3f %s"),R.last,R.lastClean?TEXT(""):TEXT("×")):TEXT("ПОСЛ.   —"),215,Bottom+11,White);
    Text(R.best>0?FString::Printf(TEXT("ЛУЧШИЙ   %.3f"),R.best):TEXT("ЛУЧШИЙ   —"),423,Bottom+11,White);
    Text(FString::Printf(TEXT("СХОДЫ   %d"),R.offs),635,Bottom+11,White);
    Text(FString::Printf(TEXT("ГАЗ   %d%%"),FMath::RoundToInt(100*S.Throttle)),802,Bottom+11,White);
    DrawRect(Red,923*K,(Bottom+18)*K,134*K*S.Throttle,6*K);
    Text(FString::Printf(TEXT("Q/E  Отклик %.0f%%     Z/X  Тормоз %.0f%%     C  Камера     D  Демо     G  8 моделей     P  Пауза     R  Сброс     B  Тест     M  Звук"),100*S.Response,100*S.Brake),80,Bottom+38,Dim,.82f);
    if(S.Bench){
        DrawRect(Panel,14*K,59*K,530*K,34*K);
        Text(FString::Printf(TEXT("ТЕСТ   %d×    %s    %.0f с    /    B  Отмена"),S.Bench,
            S.Paused?TEXT("Пауза  [P]"):S.Elapsed<3?TEXT("Прогрев"):TEXT("Замер"),15.-S.Elapsed),26,66,White);
    }else if(S.Paused||S.Demo||R.out>0){
        DrawRect(Panel,14*K,59*K,392*K,34*K);
        Text(S.Paused?(S.Demo?TEXT("ПАУЗА    /    P  Продолжить"):TEXT("1–8   Дорожка      RT / Пробел   Старт")):
            R.out>0?TEXT("СХОД    /    Возврат в паз"):TEXT("ДЕМО    /    D  Взять управление"),26,66,White);
    }
    if(!S.Report.IsEmpty()&&(S.Bench||S.Paused)){
        DrawRect(Panel,14*K,99*K,610*K,34*K);
        Text(S.Report,26,106,White);
    }
    const FVector Target=Position(R.location())+FVector(0,0,4);
    FVector2D Pix;
    if(S.View!=2&&GetOwningPlayerController()->ProjectWorldLocationToScreen(Target,Pix,true)){
        DrawRect(White,Pix.X-6*K,Pix.Y-10*K,12*K,7*K);
        DrawRect(Lane,Pix.X-5*K,Pix.Y-9*K,10*K,5*K);
    }
}
