export const CII_REVIEW_SCHEMA='uxml-topology-v1-cii14-review';
export const CII_REVIEW_HOLD='Original CII14 geometry review source: complete explicit mechanical input review before production solve. Diagnostic references cannot clear this hold.';
export const isCiiReviewGraph=g=>g?.adapter?.name==='cii-to-uxml'&&g.header?.axes?.source?.format==='CII 14'&&(g.header?.purpose==='geometry-review-only'||g.header?.analysisRelease==='BLOCKED');
export const stableJson=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function sourceReview(rawText){
 return {schema:'iso-cii14-source-review/v1',rawText,analysisRelease:'BLOCKED',rigidReviews:[],farTangentReviews:[],exactElbowReviews:[]};
}
export function assertArchiveReceipt(archive,original){
 if(archive?.review?.schema!=='iso-cii14-source-review/v1'||archive.review.analysisRelease!=='BLOCKED'||typeof archive.review.rawText!=='string'||!original?.cii14SourceReview||!archive.sourceMap?.graph||stableJson(archive.sourceMap.graph)!==stableJson(original.sourceMap.graph)||stableJson(archive.sourceMap.nodes)!==stableJson(original.sourceMap.nodes)||stableJson(archive.sourceMap.segments)!==stableJson(original.sourceMap.segments))throw Error('CII14_REVIEW_ARCHIVE_CUSTODY: invalid or changed original source map.');
 if(!Array.isArray(archive.review.rigidReviews)||!Array.isArray(archive.review.farTangentReviews)||!Array.isArray(archive.review.exactElbowReviews))throw Error('CII14_REVIEW_ARCHIVE_CUSTODY: invalid review receipts.');
 return archive;
}
