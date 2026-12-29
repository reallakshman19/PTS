import {solveContactHistoryKernel} from '../src/iso3d/solvers/engine/frame/contactHistory.js';
import {createPrecisionReferenceEngine} from '../src/iso3d/precision-solvers/precisionReferenceEngine.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
import {c38Tests} from './fixtures/contact-ideal-c38-tests.mjs';
const precision=createPrecisionReferenceEngine();
c38Tests('PTS-common',solveContactHistoryKernel);
c38Tests('PTS-precision',input=>precision.runSolver('contact-history',input));
c38Tests('PTS-network',payload=>runNetworkSolverJob({method:'contact-history',payload}));
