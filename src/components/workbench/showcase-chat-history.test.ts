import {afterEach,beforeEach, expect, it, vi} from "vitest";
import {activeChatKey, openChatHistory, readChatHistorySnapshot, recordChatHistory, showcaseChatSourcePath, writeChatHistory, type Conversation} from "./showcase-chat-history";

beforeEach(()=>{
 const values=new Map<string,string>();
 vi.stubGlobal("localStorage",{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)});
});
afterEach(()=>vi.unstubAllGlobals());
const source={conversationId:"exact-id",messageId:17};
const snapshot={id:source.conversationId,chatActive:true,messages:[{id:17,role:"user",text:"Same text"},{id:18,role:"assistant",text:"Result"}]};
const conversation:Conversation={id:source.conversationId,title:"Identical title",description:"Details",time:"Today",favorite:false,snapshot};

it("resolves only the original user message for the same organization and member",()=>{
 recordChatHistory("org","member",source.conversationId,snapshot,conversation.title,conversation.description);
 expect(showcaseChatSourcePath(source,"org","member")).toContain("conversationId=exact-id&messageId=17");
 expect(showcaseChatSourcePath(source,"org","other")).toBeUndefined();
 expect(showcaseChatSourcePath(source,"other","member")).toBeUndefined();
 expect(showcaseChatSourcePath({...source,messageId:18},"org","member")).toBeUndefined();
 expect(showcaseChatSourcePath({...source,conversationId:"other-id"},"org","member")).toBeUndefined();
});

it("rejects stale collection actions and ambiguous or deleted source links",()=>{
 writeChatHistory("org","member",[{...conversation,deleted:true}]);
 expect(openChatHistory("org","member",conversation)).toBe(false);
 expect(localStorage.getItem(activeChatKey("org","member"))).toBeNull();
 expect(readChatHistorySnapshot("org","member",source.conversationId,17)).toBeUndefined();
 writeChatHistory("org","member",[{...conversation,snapshot:{...snapshot,messages:[...snapshot.messages,{id:17,role:"user",text:"Another event"}]}}]);
 expect(readChatHistorySnapshot("org","member",source.conversationId,17)).toBeUndefined();
 writeChatHistory("org","member",[conversation,conversation]);
 expect(openChatHistory("org","member",conversation)).toBe(false);
});
