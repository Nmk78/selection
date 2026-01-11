"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { Lock, Users, Gavel, Crown } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Card, CardHeader, CardTitle, CardContent } from "../ui/card";
import { Skeleton } from "../ui/skeleton";

type Round = "closed" | "voting" | "judge" | "result";

export default function RoundManager() {
  const [currentRound, setCurrentRound] = useState<Round>("closed");
  const [updating, setUpdating] = useState(false);

  const metadata = useQuery(api.metadata.getActive);
  const updateRoundMutation = useMutation(api.metadata.updateRound);

  const isLoading = metadata === undefined;

  useEffect(() => {
    if (metadata) {
      const round = metadata.round as Round;
      setCurrentRound(round || "closed");
    }
  }, [metadata]);

  const setRound = async (round: Round) => {
    console.log("🚀 ~ setRound ~ round:", round)
    if (!metadata) return;
    
    setUpdating(true);
    try {
      await updateRoundMutation({ 
        id: metadata._id, 
        round: round as "voting" | "judge" | "result"
      });
      if(round === currentRound){
        setCurrentRound("closed");
      } else {
        setCurrentRound(round);
      }
        toast({
          title: "Success",
          description: `Round set to ${round}.`,
        });
    } catch (error) {
      console.error("Failed to update round state:", error);
      toast({
        title: "Error",
        description: "Failed to update round state. Try again.",
        variant: "destructive",
      });
    } finally {
      setUpdating(false);
    }
  };

  const getStateIcon = (state: Round) => {
    switch (state) {
      case "closed":
        return <Lock className="w-12 h-12 text-gray-500" />;
      case "voting":
        return <Users className="w-12 h-12 text-blue-500" />;
      case "judge":
        return <Gavel className="w-12 h-12 text-yellow-500" />;
      case "result":
        return <Crown className="w-12 h-12 text-purple-500" />;
    }
  };

  const getStateDescription = (state: Round) => {
    switch (state) {
      case "closed":
        return "All rounds are currently closed";
      case "voting":
        return "Public voting is open - users can vote for candidates";
      case "judge":
        return "Judge round is open - judges can rate top candidates";
      case "result":
        return "Results are displayed - winners are publicly visible";
    }
  };

  const getStateLabel = (state: Round) => {
    switch (state) {
      case "closed":
        return "Closed";
      case "voting":
        return "Voting Open";
      case "judge":
        return "Judge Round Open";
      case "result":
        return "Results Published";
    }
  };

  if (isLoading) {
    return (
      <Card className="row-span-4 md:col-span-3 md:row-span-3">
        <CardHeader>
          <CardTitle>Round Management</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-col-reverse md:flex-row justify-around">
              <div className="space-y-4 md:w-[50%] flex flex-col justify-start mt-5 md:mt-0">
                <div className="space-y-2">
                  {[...Array(4)].map((_, index) => (
                    <div key={index} className="flex items-center justify-between">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-5 w-10" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="w-full md:w-[45%]">
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="row-span-4 md:col-span-3 md:row-span-3">
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          Round Management
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex flex-col-reverse md:flex-row justify-around">
            <div className="space-y-4 md:w-[50%] flex flex-col justify-start mt-5 md:mt-0">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="voting-round" className="text-base font-semibold">
                    Voting
                  </Label>
                  <Switch
                    id="voting-round"
                    checked={currentRound === "voting"}
                    onCheckedChange={(checked) => {
                      checked ? setRound("voting") : setRound("closed");
                    }}
                    disabled={updating}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="judge-round" className="text-base font-semibold">
                    Judge Round
                  </Label>
                  <Switch
                    id="judge-round"
                    checked={currentRound === "judge"}
                    onCheckedChange={(checked) => {
                      checked ? setRound("judge") : setRound("closed");
                    }}
                    disabled={updating}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="result-round" className="text-base font-semibold">
                    Results
                  </Label>
                  <Switch
                    id="result-round"
                    checked={currentRound === "result"}
                    onCheckedChange={(checked) => {
                      checked ? setRound("result") : setRound("closed");
                    }}
                    disabled={updating}
                  />
                </div>
              </div>
            </div>
            <div className="w-full md:w-[45%]">
              <div className="flex flex-grow h-32 items-center justify-center bg-gray-100 p-4 rounded-lg">
                <div className="flex flex-col items-center space-y-2">
                  {getStateIcon(currentRound)}
                  <span className="text-sm font-semibold text-gray-700 text-center">
                    {getStateLabel(currentRound)}
                  </span>
                  {/* <span className="text-xs text-gray-500 text-center">
                    {getStateDescription(currentRound)}
                  </span> */}
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
