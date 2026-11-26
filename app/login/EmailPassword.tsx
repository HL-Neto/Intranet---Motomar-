"use client";

import { User } from "@supabase/supabase-js";
import { useState } from "react";

type EmailPasswordProps = {
    
    user:User | null;

};

type Mode = "signup" | "signin"


export default function EmailPassword({ user }:EmailPasswordProps){
    const [mode, setMode] = useState<Mode>("signup")
    
    return(
        <div>
            <h1>Email Password</h1>
        </div>

    )

}